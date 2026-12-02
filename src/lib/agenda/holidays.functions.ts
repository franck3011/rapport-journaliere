import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export type PublicHoliday = {
  date: string; // yyyy-MM-dd
  localName: string;
  name: string;
};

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
          localName: item.localName ?? item.name ?? "",
          name: item.name ?? item.localName ?? "",
        }));

      cache.set(year, { at: Date.now(), data: list });
      return list;
    } catch {
      return hit?.data ?? [];
    }
  });
