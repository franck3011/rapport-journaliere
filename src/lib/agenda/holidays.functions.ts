import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export type PublicHoliday = {
  date: string; // yyyy-MM-dd
  localName: string;
  name: string;
  description: string;
};


/**
 * Explication affichée au clic sur un jour férié.
 * L'API ne fournit qu'un intitulé : la description est écrite ici, en français.
 */
const DESCRIPTIONS: Array<{ match: RegExp; text: string }> = [
  { match: /jour de l.?an|nouvel an/i, text: "Premier jour de l'année civile. Jour férié, chômé et payé sur toute l'étendue du territoire." },
  { match: /lundi de p[aâ]ques/i, text: "Lendemain du dimanche de Pâques, fête chrétienne de la résurrection. Jour férié et chômé." },
  { match: /f[eê]te du travail/i, text: "Journée internationale des travailleurs. Jour férié et chômé, souvent marqué par des défilés syndicaux." },
  { match: /ascension/i, text: "Quarantième jour après Pâques, fête chrétienne. Jour férié et chômé." },
  { match: /pentec[oô]te/i, text: "Lendemain de la Pentecôte, cinquante jours après Pâques. Jour férié et chômé." },
  { match: /f[eê]te nationale|ind[eé]pendance/i, text: "Commémoration de l'accession de la Côte d'Ivoire à l'indépendance, le 7 août 1960. Jour férié et chômé." },
  { match: /assomption/i, text: "Fête catholique de l'Assomption de la Vierge Marie. Jour férié et chômé." },
  { match: /toussaint/i, text: "Fête de tous les saints, le 1er novembre. Jour férié et chômé." },
  { match: /paix/i, text: "Journée nationale de la Paix, instituée pour célébrer la réconciliation nationale. Jour férié et chômé." },
  { match: /no[eë]l/i, text: "Fête chrétienne de la Nativité, le 25 décembre. Jour férié et chômé." },
  { match: /ramadan|fitr/i, text: "Aïd el-Fitr : fête musulmane marquant la fin du mois de jeûne du Ramadan. Jour férié et chômé." },
  { match: /tabaski|adha|mouton/i, text: "Aïd el-Kébir (Tabaski) : fête musulmane du sacrifice, en mémoire du sacrifice d'Abraham. Jour férié et chômé." },
  { match: /destin|qadr/i, text: "Nuit du Destin (Laylat al-Qadr), nuit la plus sacrée du Ramadan. Le lendemain est férié et chômé." },
  { match: /proph[eè]te|mawlid|maouloud/i, text: "Anniversaire de la naissance du Prophète Mahomet (Maouloud). Jour férié et chômé." },
];


/**
 * L'API renvoie parfois l'intitulé en anglais : on le traduit systématiquement.
 * La description affichée doit toujours être en français.
 */
const NOMS_FR: Array<{ match: RegExp; nom: string }> = [
  { match: /new year'?s? day|nouvel an/i, nom: "Jour de l'An" },
  { match: /easter monday|lundi de p[aâ]ques/i, nom: "Lundi de Pâques" },
  { match: /labou?r day|f[eê]te du travail/i, nom: "Fête du Travail" },
  { match: /ascension/i, nom: "Ascension" },
  { match: /whit monday|pentec[oô]te/i, nom: "Lundi de Pentecôte" },
  { match: /independence|national day|f[eê]te nationale/i, nom: "Fête Nationale" },
  { match: /assumption|assomption/i, nom: "Assomption" },
  { match: /all saints|toussaint/i, nom: "Toussaint" },
  { match: /peace|paix/i, nom: "Journée Nationale de la Paix" },
  { match: /christmas|no[eë]l/i, nom: "Noël" },
  { match: /eid al-?fitr|ramadan/i, nom: "Aïd el-Fitr (fin du Ramadan)" },
  { match: /eid al-?adha|tabaski|sacrifice/i, nom: "Tabaski (Aïd el-Kébir)" },
  { match: /laylat|destiny|destin|qadr/i, nom: "Lendemain de la Nuit du Destin" },
  { match: /mawlid|prophet|maouloud/i, nom: "Anniversaire de la naissance du Prophète" },
  { match: /good friday|vendredi saint/i, nom: "Vendredi Saint" },
  { match: /africa day|journ[eé]e de l'afrique/i, nom: "Journée de l'Afrique" },
];

function nomFrancais(localName: string, name: string): string {
  const haystack = `${localName} ${name}`;
  const trouve = NOMS_FR.find((entry) => entry.match.test(haystack));
  if (trouve) return trouve.nom;
  // Rien de reconnu : on garde l'intitulé local si l'API l'a fourni en français.
  const local = (localName || name || "").trim();
  return local || "Jour férié";
}
function describe(localName: string, name: string): string {
  const haystack = `${localName} ${name}`;
  const found = DESCRIPTIONS.find((entry) => entry.match.test(haystack));
  return found ? found.text : "Jour férié officiel en Côte d'Ivoire. Jour chômé et payé.";
}
type CacheEntry = { at: number; data: PublicHoliday[] };

// Cache mémoire : les jours fériés ne changent pas d'une requête à l'autre.
const cache = new Map<number, CacheEntry>();
const DAY = 24 * 60 * 60 * 1000;

/**
 * Jours fériés officiels, récupérés sur Internet puis mis en cache 24 h.
 *
 * Source : date.nager.at (API publique). Si le réseau ou l'API est indisponible,
 * on renvoie une liste vide : l'agenda continue de fonctionner, simplement sans
 * les jours fériés.
 */
export const getPublicHolidays = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => {
    const year = Number((data as any)?.year);
    const safe = Number.isFinite(year) && year >= 2000 && year <= 2100 ? Math.trunc(year) : new Date().getFullYear();
    return { year: safe };
  })
  .handler(async ({ data }): Promise<PublicHoliday[]> => {
    const { year } = data;
    const hit = cache.get(year);
    if (hit && Date.now() - hit.at < DAY) return hit.data;

    try {
      const response = await fetch(`https://date.nager.at/api/v3/PublicHolidays/${year}/CI`, {
        headers: { accept: "application/json" },
        signal: AbortSignal.timeout(6000),
      });
      if (!response.ok) return hit?.data ?? [];

      const raw = (await response.json()) as Array<{ date: string; localName: string; name: string }>;
      const list = raw
        .filter((item) => item?.date)
        .map((item) => ({
          date: item.date.slice(0, 10),
          localName: nomFrancais(item.localName ?? "", item.name ?? ""),
          name: nomFrancais(item.localName ?? "", item.name ?? ""),
          description: describe(item.localName ?? "", item.name ?? ""),
        }));

      cache.set(year, { at: Date.now(), data: list });
      return list;
    } catch {
      return hit?.data ?? [];
    }
  });
