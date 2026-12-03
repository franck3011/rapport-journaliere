import { createClient } from "@supabase/supabase-js";
import { createRequire } from "node:module";

/**
 * `web-push` est chargé à l'exécution, pas à la compilation : le bundler ne le
 * résout pas, donc son absence éventuelle ne casse plus le build.
 */
function loadWebPush(): any | null {
  try {
    const require = createRequire(import.meta.url);
    return require("web-push");
  } catch (error: any) {
    console.warn("[push] module web-push indisponible :", error?.message);
    return null;
  }
}

const webpush = loadWebPush();

let configured = false;

function configure() {
  if (configured) return true;
  if (!webpush) return false;
  const publicKey = process.env.VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  const subject = process.env.VAPID_SUBJECT ?? "mailto:contact@dailybrief.app";
  if (!publicKey || !privateKey) return false;
  webpush.setVapidDetails(subject, publicKey, privateKey);
  configured = true;
  return true;
}

function admin() {
  const url = process.env.SUPABASE_URL ?? process.env.VITE_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  return createClient(url, key, { auth: { persistSession: false } });
}

type Payload = { title: string; body: string; url?: string };

/**
 * Envoie une notification push à une liste d'utilisateurs.
 *
 * Les abonnements expirés (404/410) sont supprimés au passage : le navigateur
 * ne les accepte plus.
 */
export async function sendPushToUsers(userIds: string[], payload: Payload): Promise<void> {
  if (userIds.length === 0) return;
  if (!configure()) {
    console.warn("[push] clés VAPID absentes : envoi ignoré");
    return;
  }

  const supabase = admin();
  if (!supabase) {
    console.warn("[push] client administrateur indisponible : envoi ignoré");
    return;
  }

  const { data: subscriptions, error } = await supabase
    .from("push_subscriptions")
    .select("id, endpoint, p256dh, auth")
    .in("user_id", userIds);

  if (error || !subscriptions?.length) return;

  const body = JSON.stringify({
    title: payload.title,
    body: payload.body,
    url: payload.url ?? "/messages",
  });

  await Promise.all(
    subscriptions.map(async (row) => {
      try {
        await webpush.sendNotification(
          {
            endpoint: row.endpoint,
            keys: { p256dh: row.p256dh, auth: row.auth },
          },
          body,
        );
      } catch (err: any) {
        const status = err?.statusCode;
        if (status === 404 || status === 410) {
          await supabase.from("push_subscriptions").delete().eq("id", row.id);
        } else {
          console.error("[push] échec d'envoi :", status, err?.message);
        }
      }
    }),
  );
}
