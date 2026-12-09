/**
 * Récupération automatique après un déploiement.
 *
 * Quand une nouvelle version est publiée, les fichiers JavaScript portent de
 * nouveaux noms. Un onglet resté ouvert (ou un cache de service worker) peut
 * demander un ancien nom : le navigateur reçoit alors une 404 et l'écran
 * « Cette page n'a pas pu se charger » apparaissait.
 *
 * Ici, on recharge l'application une fois, en purgeant le cache du service
 * worker si le premier rechargement ne suffit pas.
 */

const RELOAD_KEY = "dailybrief:chunk-reload";
const CLEAN_KEY = "dailybrief:chunk-clean";

function isChunkError(message: string): boolean {
  return (
    /Failed to fetch dynamically imported module/i.test(message) ||
    /Importing a module script failed/i.test(message) ||
    /error loading dynamically imported module/i.test(message) ||
    /Loading chunk .* failed/i.test(message)
  );
}

async function purgeCachesAndReload(): Promise<void> {
  try {
    sessionStorage.setItem(CLEAN_KEY, "1");
    if ("caches" in window) {
      const keys = await caches.keys();
      await Promise.all(keys.map((key) => caches.delete(key)));
    }
    if ("serviceWorker" in navigator) {
      const registrations = await navigator.serviceWorker.getRegistrations();
      await Promise.all(registrations.map((registration) => registration.unregister()));
    }
  } catch {
    // on recharge quand même
  }
  window.location.reload();
}

function recover(): void {
  try {
    if (!sessionStorage.getItem(RELOAD_KEY)) {
      sessionStorage.setItem(RELOAD_KEY, "1");
      window.location.reload();
      return;
    }
    if (!sessionStorage.getItem(CLEAN_KEY)) {
      void purgeCachesAndReload();
      return;
    }
  } catch {
    window.location.reload();
  }
}

/** Installe les écouteurs ; à appeler une seule fois côté navigateur. */
export function installChunkRecovery(): void {
  if (typeof window === "undefined") return;

  // Signalé par le chargeur de modules de Vite.
  window.addEventListener("vite:preloadError", (event) => {
    event.preventDefault();
    recover();
  });

  // Cas générique : promesse rejetée par un import dynamique.
  window.addEventListener("unhandledrejection", (event) => {
    const message = String((event.reason && event.reason.message) || event.reason || "");
    if (isChunkError(message)) {
      event.preventDefault();
      recover();
    }
  });

  // Rechargement réussi : on remet le compteur à zéro.
  window.addEventListener("load", () => {
    try {
      sessionStorage.removeItem(RELOAD_KEY);
    } catch {
      // rien à faire
    }
  });
}
