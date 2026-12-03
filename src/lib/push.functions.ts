import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

const SubscriptionInput = z.object({
  endpoint: z.string().url().max(1000),
  p256dh: z.string().min(10).max(300),
  auth: z.string().min(5).max(100),
  userAgent: z.string().max(300).optional().default(""),
});

/** Enregistre (ou rafraîchit) l'abonnement push de ce navigateur. */
export const savePushSubscription = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => SubscriptionInput.parse(data))
  .handler(async ({ data, context }) => {
    const db: any = context.supabase;
    const { error } = await db.from("push_subscriptions").upsert(
      {
        user_id: context.userId,
        endpoint: data.endpoint,
        p256dh: data.p256dh,
        auth: data.auth,
        user_agent: data.userAgent,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "endpoint" },
    );
    if (error) throw new Error(error.message);
    return { ok: true };
  });

/** Supprime l'abonnement de ce navigateur (désactivation). */
export const removePushSubscription = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => z.object({ endpoint: z.string().max(1000) }).parse(data))
  .handler(async ({ data, context }) => {
    const db: any = context.supabase;
    const { error } = await db
      .from("push_subscriptions")
      .delete()
      .eq("endpoint", data.endpoint);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

/** Clé publique VAPID, nécessaire pour s'abonner côté navigateur. */
export const getPushPublicKey = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async () => ({ key: process.env.VAPID_PUBLIC_KEY ?? "" }));

/**
 * Prévient les destinataires d'un message par notification push.
 *
 * Appelé juste après l'envoi d'un message : c'est le serveur qui contacte les
 * navigateurs, donc l'alerte arrive même si l'application est fermée.
 */
export const pushNewMessage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => z.object({ messageId: z.string().uuid() }).parse(data))
  .handler(async ({ data, context }) => {
    const { data: message } = await context.supabase
      .from("company_chat_messages")
      .select("id, company_id, sender_id, recipient_id, body")
      .eq("id", data.messageId)
      .maybeSingle();

    if (!message || message.sender_id !== context.userId) return { sent: 0 };

    const { data: sender } = await context.supabase
      .from("profiles")
      .select("full_name, email")
      .eq("id", message.sender_id)
      .maybeSingle();
    const auteur = sender?.full_name || sender?.email?.split("@")[0] || "Un collègue";

    let destinataires: string[] = [];
    if (message.recipient_id) {
      destinataires = [message.recipient_id];
    } else {
      const { data: membres } = await context.supabase
        .from("company_members")
        .select("user_id")
        .eq("company_id", message.company_id);
      destinataires = (membres ?? [])
        .map((row: any) => row.user_id)
        .filter((id: string) => id !== message.sender_id);
    }

    const { sendPushToUsers } = await import("@/lib/push.server");
    await sendPushToUsers(destinataires, {
      title: message.recipient_id ? `${auteur} vous a écrit` : `${auteur} — salon général`,
      body: message.body.slice(0, 140),
      url: "/messages",
    });

    return { sent: destinataires.length };
  });

/** Prévient une personne qu'une action lui est assignée. */
export const pushActionAssigned = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => z.object({ actionId: z.string().uuid() }).parse(data))
  .handler(async ({ data, context }) => {
    const db: any = context.supabase;
    const { data: action } = await db
      .from("report_actions")
      .select("id, title, owner_id, created_by, due_date")
      .eq("id", data.actionId)
      .maybeSingle();

    if (!action || !action.owner_id || action.owner_id === context.userId) return { sent: 0 };

    const echeance = action.due_date
      ? ` — pour le ${new Date(action.due_date).toLocaleDateString("fr-FR")}`
      : "";

    const { sendPushToUsers } = await import("@/lib/push.server");
    await sendPushToUsers([action.owner_id], {
      title: "Une action vous a été assignée",
      body: `${action.title}${echeance}`,
      url: "/actions",
    });

    return { sent: 1 };
  });
