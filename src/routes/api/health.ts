import { createFileRoute } from "@tanstack/react-router";

/**
 * État de configuration côté serveur, sans aucune donnée sensible.
 *
 * Permet de vérifier depuis l'extérieur que les secrets nécessaires aux
 * notifications push sont bien présents sur l'environnement déployé.
 *
 *   GET /api/health → { "vapid": true, "serviceRole": true, "ai": true }
 */
export const Route = createFileRoute("/api/health")({
  server: {
    handlers: {
      GET: async () => {
        const body = {
          vapidPublic: Boolean(process.env.VAPID_PUBLIC_KEY),
          vapidPrivate: Boolean(process.env.VAPID_PRIVATE_KEY),
          vapidSubject: Boolean(process.env.VAPID_SUBJECT),
          serviceRole: Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY),
          supabaseUrl: Boolean(process.env.SUPABASE_URL ?? process.env.VITE_SUPABASE_URL),
          ai: Boolean(process.env.GEMINI_API_KEY),
          env: process.env.VERCEL_ENV ?? process.env.NODE_ENV ?? "inconnu",
          at: new Date().toISOString(),
        };

        return new Response(JSON.stringify(body, null, 2), {
          status: 200,
          headers: {
            "content-type": "application/json; charset=utf-8",
            "cache-control": "no-store",
          },
        });
      },
    },
  },
});
