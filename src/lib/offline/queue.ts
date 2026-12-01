import type { ReportInputData } from "@/lib/reports.functions";

/**
 * File d'attente locale des rapports non envoyés.
 * Chaque file est isolée par compte pour éviter qu'un autre utilisateur du
 * même appareil envoie les rapports du compte précédent.
 */
const LEGACY_KEY = "dailybrief:offline-reports";
const KEY_PREFIX = "dailybrief:offline-reports:user:";

export type QueuedReport = {
  id: string;
  payload: ReportInputData;
  at: string;
  label: string;
};

type LegacyQueuedReport = Record<string, unknown> & { payload: ReportInputData };

function keyFor(userId: string): string {
  return KEY_PREFIX + encodeURIComponent(userId);
}

function createId(): string {
  return typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
    ? crypto.randomUUID()
    : Date.now().toString(36) + "-" + Math.random().toString(36).slice(2);
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" ? (value as Record<string, unknown>) : null;
}

function readArray(key: string): unknown[] {
  try {
    const raw = localStorage.getItem(key);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function isQueuedReport(value: unknown): value is QueuedReport {
  const item = asRecord(value);
  return !!(
    item &&
    typeof item.id === "string" &&
    asRecord(item.payload) &&
    typeof item.at === "string" &&
    typeof item.label === "string"
  );
}

function isLegacyQueuedReport(value: unknown): value is LegacyQueuedReport {
  const item = asRecord(value);
  return !!(item && asRecord(item.payload));
}

export function listQueued(userId: string): QueuedReport[] {
  if (!userId) return [];
  return readArray(keyFor(userId)).filter(isQueuedReport);
}

function write(userId: string, items: QueuedReport[]): boolean {
  if (!userId) return false;
  try {
    localStorage.setItem(keyFor(userId), JSON.stringify(items.slice(-20)));
    return true;
  } catch {
    return false;
  }
}

/** Retourne false si le navigateur n'a pas pu conserver le rapport. */
export function enqueueReport(userId: string, payload: ReportInputData): boolean {
  if (!userId) return false;
  const id = createId();
  const items = listQueued(userId);
  items.push({
    id,
    payload,
    at: new Date().toISOString(),
    label: payload.title || "Rapport sans titre",
  });
  return write(userId, items) && listQueued(userId).some((item) => item.id === id);
}

/** Retourne les entrées locales au compte qui vient de les créer. */
export function removeQueued(userId: string, id: string): void {
  if (!userId) return;
  write(
    userId,
    listQueued(userId).filter((item) => item.id !== id),
  );
}

/**
 * Les anciennes entrées ne contiennent pas de propriétaire vérifiable.
 * Elles ne sont transférées qu'après un choix explicite de l'utilisateur.
 */
export function getLegacyQueueCount(): number {
  return readArray(LEGACY_KEY).filter(isLegacyQueuedReport).length;
}

export function adoptLegacyQueue(userId: string): number {
  if (!userId) return 0;

  let legacy: LegacyQueuedReport[];
  try {
    const raw = localStorage.getItem(LEGACY_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return 0;
    legacy = parsed.filter(isLegacyQueuedReport);
  } catch {
    return 0;
  }

  if (legacy.length === 0) return 0;

  const adopted: QueuedReport[] = legacy.map((item) => ({
    id: createId(),
    payload: item.payload,
    at: typeof item.at === "string" ? item.at : new Date().toISOString(),
    label: typeof item.label === "string" ? item.label : "Rapport sans titre",
  }));
  const combined = [...listQueued(userId), ...adopted].slice(-20);
  if (!write(userId, combined)) return 0;

  const savedIds = new Set(listQueued(userId).map((item) => item.id));
  if (!adopted.every((item) => savedIds.has(item.id))) return 0;

  try {
    localStorage.removeItem(LEGACY_KEY);
  } catch {
    return 0;
  }
  return adopted.length;
}

/** Une erreur réseau (et non une erreur métier renvoyée par le serveur). */
export function isOfflineError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error ?? "");
  return /failed to fetch|networkerror|network request failed|load failed|fetch failed|offline/i.test(
    message,
  );
}
