export type TourStep = {
  /** attribut data-tour ciblé ; si absent du DOM, l'étape est ignorée */
  target: string;
  title: string;
  text: string;
  /** où placer la bulle par rapport à la cible */
  placement?: "top" | "bottom" | "left" | "right";
};

export type TourDefinition = {
  id: string;
  label: string;
  /** chemin préfixe où ce guide s'applique */
  path: string;
  steps: TourStep[];
};

/**
 * Guides de prise en main.
 *
 * Le guide `accueil` tourne une seule fois, à la première connexion : il décrit
 * la navigation. Les autres se déclenchent à la première visite de leur page.
 */
export const TOURS: TourDefinition[] = [
  {
    id: "accueil",
    label: "Découverte",
    path: "/",
    steps: [
      {
        target: "brand",
        title: "Bienvenue dans DailyBrief",
        text: "Cette barre latérale est votre point de départ. Suivez les flèches, vous en avez pour une minute.",
        placement: "right",
      },
      {
        target: "apps",
        title: "Applications",
        text: "Tous vos modules au même endroit : rapports, agenda, planning, inventaire, projets…",
        placement: "right",
      },
      {
        target: "nav-current",
        title: "Le module ouvert",
        text: "Les écrans du module courant s'affichent ici. Le reste passe par Applications.",
        placement: "right",
      },
      {
        target: "notifications",
        title: "Notifications",
        text: "Validation, affectation, message : tout arrive ici.",
        placement: "bottom",
      },
      {
        target: "profile",
        title: "Votre compte",
        text: "Profil, identité de l'entreprise et activation des notifications sur téléphone.",
        placement: "bottom",
      },
      {
        target: "messages",
        title: "Discussion",
        text: "Le nombre de messages non lus et le nombre de conversations apparaissent sur l'enveloppe.",
        placement: "right",
      },
    ],
  },
  {
    id: "rapports",
    label: "Rapports",
    path: "/reports",
    steps: [
      {
        target: "reports-new",
        title: "Créer un rapport",
        text: "Le bouton + ouvre le formulaire. Vous pouvez le rédiger vous-même ou laisser l'IA le faire.",
        placement: "bottom",
      },
      {
        target: "reports-search",
        title: "Retrouver un rapport",
        text: "Cherchez par titre, introduction ou auteur ; les mois se chargent à la demande.",
        placement: "top",
      },
      {
        target: "reports-tools",
        title: "Rapport mensuel et combinaison",
        text: "Générez un rapport du mois, ou combinez plusieurs jours en un seul document.",
        placement: "bottom",
      },
    ],
  },
  {
    id: "formulaire",
    label: "Nouveau rapport",
    path: "/reports/new",
    steps: [
      {
        target: "form-ai",
        title: "L'assistant IA",
        text: "Décrivez votre journée en quelques mots : il rédige les paragraphes et les tableaux.",
        placement: "left",
      },
      {
        target: "form-coherence",
        title: "Contrôle de cohérence",
        text: "Relit le rapport avant envoi : dates, chiffres, contradictions.",
        placement: "left",
      },
      {
        target: "form-save",
        title: "Enregistrer",
        text: "Le rapport part ensuite en validation selon votre hiérarchie.",
        placement: "top",
      },
    ],
  },
  {
    id: "discussion",
    label: "Discussion",
    path: "/messages",
    steps: [
      {
        target: "messages-bell",
        title: "Vos compteurs",
        text: "À gauche le nombre de messages, à droite le nombre de conversations concernées.",
        placement: "bottom",
      },
      {
        target: "messages-composer",
        title: "Écrire",
        text: "Entrée envoie, Maj+Entrée retourne à la ligne. Vos collègues sont notifiés.",
        placement: "top",
      },
    ],
  },
  {
    id: "agenda",
    label: "Agenda",
    path: "/agenda",
    steps: [
      {
        target: "agenda-calendar",
        title: "Calendrier",
        text: "Les jours fériés arrivent automatiquement. Cliquez un jour pour voir son détail.",
        placement: "bottom",
      },
      {
        target: "agenda-new",
        title: "Programmer",
        text: "Un événement, une récurrence, un rappel : tout se règle ici.",
        placement: "top",
      },
    ],
  },
];

export const TOUR_START_EVENT = "dailybrief:start-tour";

const doneKey = (userId: string, tourId: string) => `dailybrief:tour:${userId}:${tourId}`;

export function isTourDone(userId: string, tourId: string): boolean {
  try {
    return localStorage.getItem(doneKey(userId, tourId)) === "1";
  } catch {
    return true; // stockage indisponible : on ne harcèle pas
  }
}

export function markTourDone(userId: string, tourId: string): void {
  try {
    localStorage.setItem(doneKey(userId, tourId), "1");
  } catch {
    // sans stockage, le guide reviendra : acceptable
  }
}

export function resetTours(userId: string): void {
  try {
    for (const tour of TOURS) localStorage.removeItem(doneKey(userId, tour.id));
  } catch {
    // rien à faire
  }
}

export function tourForPath(pathname: string): TourDefinition | undefined {
  // le plus spécifique d'abord (« /reports/new » avant « /reports »)
  const sorted = [...TOURS].sort((a, b) => b.path.length - a.path.length);
  return sorted.find((tour) => pathname === tour.path || pathname.startsWith(`${tour.path}/`));
}

/** Demande le démarrage immédiat d'un guide (utilisé par le module Guide). */
export function startTour(tourId: string): void {
  window.dispatchEvent(new CustomEvent(TOUR_START_EVENT, { detail: tourId }));
}