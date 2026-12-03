import { useCallback, useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

type ChatMessage = {
  id: string;
  company_id: string;
  sender_id: string;
  recipient_id: string | null;
  body: string;
  created_at: string;
};

const storageKey = (userId: string) => `dailybrief:chat-last-read:${userId}`;
const READ_EVENT = "dailybrief:chat-read";

/**
 * Messages non lus, calculés directement depuis la table des messages.
 *
 * On ne dépend pas des notifications en base : le compteur est juste même si
 * le déclencheur SQL n'est pas installé. Le repère de lecture est conservé par
 * navigateur et par utilisateur.
 */
export function useUnreadMessages() {
  const qc = useQueryClient();
  const [me, setMe] = useState<string | null>(null);
  const [lastRead, setLastRead] = useState<string>(() => "1970-01-01T00:00:00Z");

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      const id = data.user?.id ?? null;
      setMe(id);
      if (!id) return;
      try {
        const stored = localStorage.getItem(storageKey(id));
        if (stored) setLastRead(stored);
      } catch {
        // stockage indisponible : on repart de zéro
      }
    });
  }, []);

  useEffect(() => {
    const handler = (event: Event) => {
      const detail = (event as CustomEvent<string>).detail;
      if (detail) setLastRead(detail);
    };
    window.addEventListener(READ_EVENT, handler);
    return () => window.removeEventListener(READ_EVENT, handler);
  }, []);

  const { data: messages = [] } = useQuery({
    queryKey: ["chat-unread", me],
    enabled: !!me,
    refetchInterval: 30_000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("company_chat_messages")
        .select("id, company_id, sender_id, recipient_id, body, created_at")
        .order("created_at", { ascending: false })
        .limit(120);
      if (error) throw error;
      return (data ?? []) as ChatMessage[];
    },
  });

  // Temps réel : le compteur bouge sans attendre le rafraîchissement.
  useEffect(() => {
    if (!me) return;
    const channel = supabase
      .channel(`chat-unread-${Math.random().toString(36).slice(2)}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "company_chat_messages" },
        () => {
          qc.invalidateQueries({ queryKey: ["chat-unread"] });
        },
      )
      .subscribe();
    return () => {
      try {
        void supabase.removeChannel(channel);
      } catch {
        // canal déjà fermé : rien à faire
      }
    };
  }, [me, qc]);

  const unread = useMemo(() => {
    if (!me) return [] as ChatMessage[];
    const threshold = new Date(lastRead).getTime();
    return messages.filter((message) => {
      if (message.sender_id === me) return false;
      const prive = Boolean(message.recipient_id);
      if (prive && message.recipient_id !== me) return false;
      return new Date(message.created_at).getTime() > threshold;
    });
  }, [messages, me, lastRead]);

  // Nombre de conversations concernées : le salon général compte pour une seule,
  // puis un décompte par personne en privé.
  const conversations = useMemo(() => {
    const keys = new Set<string>();
    for (const message of unread) {
      keys.add(message.recipient_id ? message.sender_id : "general");
    }
    return keys.size;
  }, [unread]);


  const markRead = useCallback(() => {
    if (!me) return;
    const now = new Date().toISOString();
    try {
      localStorage.setItem(storageKey(me), now);
    } catch {
      // on garde quand même l'état en mémoire
    }
    setLastRead(now);
    // prévient les autres instances du hook (enveloppe, page)
    window.dispatchEvent(new CustomEvent(READ_EVENT, { detail: now }));
  }, [me]);

  return { count: unread.length, conversations, messages: unread, markRead, me };
}
