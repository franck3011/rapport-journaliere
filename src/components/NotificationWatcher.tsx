import { useEffect, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";

type ChatMessage = {
  id: string;
  company_id: string;
  sender_id: string;
  recipient_id: string | null;
  body: string;
};

type Action = {
  id: string;
  title: string;
  owner_id: string;
  created_by: string;
  due_date: string | null;
};

/**
 * Notifications de l'application.
 *
 * - nouveau message d'un collègue (salon général ou conversation privée)
 * - affectation d'une action à l'utilisateur connecté
 *
 * Chaque événement produit une notification interne (toast) et, si le
 * navigateur en a la permission, une notification système — y compris lorsque
 * l'onglet n'est pas actif.
 */
export function NotificationWatcher() {
  const qc = useQueryClient();
  const meRef = useRef<string | null>(null);

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      meRef.current = data.user?.id ?? null;
    });
  }, []);

  // Permission navigateur, demandée une seule fois.
  useEffect(() => {
    if (typeof window === "undefined" || !("Notification" in window)) return;
    if (Notification.permission === "default") {
      const ask = () => {
        void Notification.requestPermission();
        window.removeEventListener("pointerdown", ask);
      };
      window.addEventListener("pointerdown", ask, { once: true });
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    let channel: ReturnType<typeof supabase.channel> | null = null;

    async function start() {
      const { data } = await supabase.auth.getUser();
      const me = data.user?.id;
      if (!me || cancelled) return;
      meRef.current = me;

      channel = supabase
        .channel(`notifications-watcher-${Math.random().toString(36).slice(2)}`)
        .on(
          "postgres_changes",
          { event: "INSERT", schema: "public", table: "company_chat_messages" },
          (payload) => {
            const message = payload.new as ChatMessage;
            if (!me || message.sender_id === me) return;
            const prive = Boolean(message.recipient_id);
            if (prive && message.recipient_id !== me) return;

            notify(
              prive ? "Nouveau message privé" : "Nouveau message",
              message.body.slice(0, 120),
            );
            qc.invalidateQueries({ queryKey: ["company-chat-messages"] });
          },
        )
        .on(
          "postgres_changes",
          { event: "INSERT", schema: "public", table: "report_actions" },
          (payload) => {
            const action = payload.new as Action;
            if (!me || action.owner_id !== me || action.created_by === me) return;

            const echeance = action.due_date
              ? ` — pour le ${new Date(action.due_date).toLocaleDateString("fr-FR")}`
              : "";
            notify("Une action vous a été assignée", `${action.title}${echeance}`);
            qc.invalidateQueries({ queryKey: ["report-actions"] });
          },
        )
        .on(
          "postgres_changes",
          { event: "UPDATE", schema: "public", table: "report_actions" },
          (payload) => {
            const next = payload.new as Action;
            const previous = payload.old as Partial<Action>;
            if (!me) return;
            if (next.owner_id !== me) return;
            if (previous.owner_id === me) return; // pas une nouvelle affectation

            const echeance = next.due_date
              ? ` — pour le ${new Date(next.due_date).toLocaleDateString("fr-FR")}`
              : "";
            notify("Une action vous a été assignée", `${next.title}${echeance}`);
          },
        )
        .subscribe();
    }

    void start();

    return () => {
      cancelled = true;
      if (channel) void supabase.removeChannel(channel);
    };
  }, [qc]);

  return null;
}

function notify(title: string, body: string) {
  toast(title, { description: body });

  if (typeof window === "undefined" || !("Notification" in window)) return;
  if (Notification.permission !== "granted") return;

  // Le service worker est indispensable sur mobile : `new Notification()` y est
  // ignoré (Android) ou interdit (iOS). On passe donc par lui dès qu'il existe.
  const options = { body, icon: "/favicon-dailybrief.png", badge: "/favicon.png", tag: title };

  void (async () => {
    try {
      const registration = await navigator.serviceWorker?.getRegistration();
      if (registration) {
        await registration.showNotification(title, options);
        return;
      }
    } catch {
      // on tentera la voie classique
    }
    try {
      new Notification(title, options);
    } catch {
      // navigateur sans notification système : le toast suffit
    }
  })();
}
