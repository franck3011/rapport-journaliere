/* Service worker DailyBrief.
 *
 *  - Les fichiers statiques hachés sont mis en cache.
 *  - Seules les pages publiques explicitement autorisées peuvent être mises en cache.
 *  - Les pages privées ne sont jamais conservées hors ligne.
 *  - Les requêtes d'écriture ne sont jamais interceptées.
 */
const VERSION = "v4";
const CACHE = "dailybrief-" + VERSION;
const PUBLIC_NAVIGATION_PATHS = new Set(["/", "/legal/privacy", "/legal/terms"]);

function offlineResponse() {
  return new Response(
    "<!doctype html><meta charset='utf-8'><meta name='viewport' content='width=device-width,initial-scale=1'><title>Hors connexion</title><body style=\"font-family:system-ui;padding:40px;text-align:center\"><h1>Hors connexion</h1><p>Reconnectez-vous pour ouvrir cette page. Vos rapports en attente seront envoyés au retour du réseau.</p></body>",
    {
      status: 503,
      headers: {
        "content-type": "text/html; charset=utf-8",
        "cache-control": "no-store",
      },
    },
  );
}

self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((key) => key.startsWith("dailybrief-") && key !== CACHE)
          .map((key) => caches.delete(key)),
      );
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/")) return;

  // Les assets nommés par hash sont publics et immuables.
  if (url.pathname.startsWith("/assets/")) {
    event.respondWith(
      (async () => {
        // Réseau d'abord : un fichier renommé après déploiement doit être récupéré.
        const cache = await caches.open(CACHE);
        try {
          const response = await fetch(request);
          if (response.ok && response.type === "basic") {
            await cache.put(request, response.clone()).catch(() => {});
          }
          return response;
        } catch {
          const cached = await cache.match(request);
          if (cached) return cached;
          return Response.error();
        }
      })(),
    );
    return;
  }

  if (request.mode === "navigate") {
    const publicNavigation = PUBLIC_NAVIGATION_PATHS.has(url.pathname);
    event.respondWith(
      (async () => {
        try {
          const response = await fetch(request);
          const cacheControl = response.headers.get("cache-control") ?? "";
          if (
            publicNavigation &&
            response.ok &&
            !/private|no-store/i.test(cacheControl)
          ) {
            const cache = await caches.open(CACHE);
            await cache.put(request, response.clone()).catch(() => {});
          }
          return response;
        } catch {
          // Ne jamais servir une ancienne page authentifiée depuis le cache.
          if (publicNavigation) {
            const cached = await caches.match(request);
            if (cached) return cached;
          }
          return offlineResponse();
        }
      })(),
    );
  }
});
// Clic sur une notification système : ouvrir (ou ramener) l'application.
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        if ("focus" in client) return client.focus();
      }
      return self.clients.openWindow((event.notification.data && event.notification.data.url) || "/messages");
    }),
  );
});
// Notification poussee par le serveur : s'affiche meme application fermee.
self.addEventListener("push", (event) => {
  let payload = { title: "DailyBrief", body: "Nouvelle notification", url: "/messages" };
  try {
    if (event.data) payload = Object.assign(payload, event.data.json());
  } catch {
    if (event.data) payload.body = event.data.text();
  }

  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      icon: "/favicon-dailybrief.png",
      badge: "/favicon.png",
      tag: payload.title,
      data: { url: payload.url || "/messages" },
    }),
  );
});
