import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export type PushDiagnostics = {
  vapidPublic: boolean;
  vapidPrivate: boolean;
  serviceRole: boolean;
  webPushModule: boolean;
  subscriptions: number;
  tableReady: boolean;
  tableError?: string;
};

/**
 * Diagnostic des notifications push.
 *
 * Permet de savoir précisément ce qui manque : clés VAPID, clé de service,
 * module web-push, table des abonnements. Rien de sensible n'est renvoyé
 * (uniquement des booléens et un compteur).
 */
export const pushDiagnostics = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<PushDiagnostics> => {
    let webPushModule = false;
    try {
      const { createRequire } = await import("node:module");
      const require = createRequire(import.meta.url);
      require.resolve("web-push");
      webPushModule = true;
    } catch {
      webPushModule = false;
    }

    const db: any = context.supabase;
    const { count, error } = await db
      .from("push_subscriptions")
      .select("id", { count: "exact", head: true });

    return {
      vapidPublic: Boolean(process.env.VAPID_PUBLIC_KEY),
      vapidPrivate: Boolean(process.env.VAPID_PRIVATE_KEY),
      serviceRole: Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY),
      webPushModule,
      subscriptions: count ?? 0,
      tableReady: !error,
      tableError: error?.message,
    };
  });
