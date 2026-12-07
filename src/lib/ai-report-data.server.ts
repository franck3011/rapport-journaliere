/**
 * Contexte de données pour l'assistant de rédaction d'un rapport.
 *
 * Un rapport journalier est un RÉCIT d'activité : il ne contient ni indicateurs
 * chiffrés, ni tableaux de suivi, ni statistiques de tâches. Ces éléments
 * relèvent du module Conformité, qui les calcule sur les données réelles.
 *
 * L'assistant ne reçoit donc ici aucune donnée issue des autres modules : il
 * écrit à partir de ce que l'utilisateur décrit, et rien d'autre.
 */
export async function buildReportDataContext(
  _supabase: any,
  _userId: string,
): Promise<string> {
  return [
    "",
    "",
    "CADRE DE RÉDACTION (important) :",
    "- Un rapport journalier raconte ce qui a été fait : paragraphes rédigés, faits, difficultés, suites.",
    "- N'ajoute AUCUNE section d'indicateurs, de statistiques, de compteurs de tâches, de budget ou de dépenses.",
    "- N'invente aucun chiffre, aucune quantité, aucun nom propre.",
    "- Si l'utilisateur demande explicitement un tableau, remplis-le uniquement avec les éléments qu'il a fournis.",
    "- Les indicateurs de conformité, de ponctualité et de suivi sont calculés dans le module Conformité, pas ici.",
  ].join("\n");
}
