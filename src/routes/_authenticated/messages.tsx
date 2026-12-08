import { useEffect, useMemo, useRef, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ArrowLeft, Hash, MessageSquare, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { cn } from "@/lib/utils";
import { supabase } from "@/integrations/supabase/client";
import { MessagesBell } from "@/components/MessagesBell";
import { PushSettingsCard } from "@/components/PushSettingsCard";
import { useUnreadMessages } from "@/hooks/useUnreadMessages";
import { useServerFn } from "@tanstack/react-start";
import { pushNewMessage } from "@/lib/push.functions";

export const Route = createFileRoute("/_authenticated/messages")({
  head: () => ({
    meta: [
      { title: "Discussion — DailyBrief" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: MessagesPage,
});

type Colleague = {
  user_id: string;
  full_name: string | null;
  email: string | null;
  avatar_url: string | null;
  company_id: string;
  company_name: string;
};

type Msg = {
  id: string;
  company_id: string;
  sender_id: string;
  recipient_id: string | null;
  body: string;
  created_at: string;
};

const nameOf = (c?: Colleague) => c?.full_name || c?.email?.split("@")[0] || "Membre";
const initials = (s: string) =>
  s.split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase();

const heure = (value: string) =>
  new Date(value).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });

const jour = (value: string) =>
  new Date(value).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });

/**
 * Module Discussion : conversations de l'entreprise.
 *
 * Le salon général est visible par tous les membres ; les conversations privées
 * sont limitées à deux personnes. L'accès est borné par RLS côté base.
 */
function MessagesPage() {
  const qc = useQueryClient();
  const [me, setMe] = useState<string | null>(null);
  const [peer, setPeer] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [unread, setUnread] = useState<Record<string, number>>({});
  const endRef = useRef<HTMLDivElement>(null);
  const { markRead } = useUnreadMessages();
  const pushFn = useServerFn(pushNewMessage);

  // Ouvrir la discussion vaut lecture : le badge retombe à zéro.
  useEffect(() => {
    markRead();
  }, [markRead, peer]);

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => setMe(data.user?.id ?? null));
  }, []);

  const { data: colleagues = [] } = useQuery({
    queryKey: ["company-chat-colleagues"],
    enabled: !!me,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("company_chat_colleagues");
      if (error) throw error;
      return (data ?? []) as Colleague[];
    },
  });

  const companyId = colleagues[0]?.company_id ?? null;
  const companyName = colleagues[0]?.company_name ?? "";

  const { data: messages = [] } = useQuery({
    queryKey: ["company-chat-messages", companyId],
    enabled: !!companyId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("company_chat_messages")
        .select("*")
        .eq("company_id", companyId!)
        .order("created_at", { ascending: true })
        .limit(300);
      if (error) throw error;
      return (data ?? []) as Msg[];
    },
  });

  // Temps réel : les messages arrivent sans rechargement.
  useEffect(() => {
    if (!companyId || !me) return;
    const channel = supabase
      .channel(`messages-page-${companyId}-${Math.random().toString(36).slice(2)}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "company_chat_messages", filter: `company_id=eq.${companyId}` },
        (payload) => {
          const incoming = payload.new as Msg;
          qc.setQueryData<Msg[]>(["company-chat-messages", companyId], (old = []) =>
            old.some((m) => m.id === incoming.id) ? old : [...old, incoming],
          );
          if (incoming.sender_id !== me) {
            const key = incoming.recipient_id ?? "general";
            setUnread((prev) => ({ ...prev, [key]: (prev[key] ?? 0) + 1 }));
          }
        },
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [companyId, me, qc]);

  const byId = useMemo(() => new Map(colleagues.map((c) => [c.user_id, c])), [colleagues]);
  const others = colleagues.filter((c) => c.user_id !== me);

  const thread = useMemo(() => {
    if (!peer || !me) return [];
    if (peer === "general") return messages.filter((m) => !m.recipient_id);
    return messages.filter(
      (m) =>
        (m.sender_id === me && m.recipient_id === peer) ||
        (m.sender_id === peer && m.recipient_id === me),
    );
  }, [messages, peer, me]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  }, [thread.length, peer]);

  async function send() {
    const body = text.trim();
    if (!body || !companyId || !me || !peer) return;
    setText("");
    const { data, error } = await supabase
      .from("company_chat_messages")
      .insert({
        company_id: companyId,
        sender_id: me,
        recipient_id: peer === "general" ? null : peer,
        body,
      })
      .select()
      .single();

    if (error) {
      setText(body);
      toast.error("Message non envoyé");
      return;
    }
    qc.setQueryData<Msg[]>(["company-chat-messages", companyId], (old = []) =>
      old.some((m) => m.id === data.id) ? old : [...old, data as Msg],
    );

    // Prévient les destinataires par notification push (app fermée incluse).
    void pushFn({ data: { messageId: data.id } }).catch(() => undefined);
  }

  if (!me) return <div className="p-8 text-sm text-muted-foreground">Chargement…</div>;

  if (!companyId) {
    return (
      <div className="mx-auto w-full max-w-3xl space-y-4 p-4 sm:space-y-6 sm:p-6 lg:p-8">
        <h1 className="text-xl font-semibold sm:text-2xl">Discussion</h1>
        <p className="text-sm text-muted-foreground">
          La messagerie d'équipe nécessite une entreprise. Créez-en une ou faites-vous inviter.
        </p>
      </div>
    );
  }

  const peerC = peer && peer !== "general" ? byId.get(peer) : undefined;
  const titre = peer === "general" ? "Salon général" : peerC ? nameOf(peerC) : "Discussion";

  const conversations: Array<{ key: string; name: string; sub: string; avatar?: string | null }> = [
    { key: "general", name: "Salon général", sub: `${companyName} · tous les membres` },
    ...others.map((c) => ({
      key: c.user_id,
      name: nameOf(c),
      sub: "Conversation privée",
      avatar: c.avatar_url,
    })),
  ];

  return (
    <div className="mx-auto w-full max-w-6xl space-y-4 p-4 sm:space-y-6 sm:p-6 lg:p-8">
      <header className="flex flex-wrap items-center gap-2">
        <h1 className="min-w-0 text-xl font-semibold tracking-tight sm:text-2xl">Discussion</h1>
        <span className="text-xs text-muted-foreground">{companyName}</span>
        <span data-tour="messages-bell" className="inline-flex"><MessagesBell /></span>
      </header>

      <PushSettingsCard />

      <div className="grid gap-4 md:grid-cols-[280px_1fr]">
        {/* Conversations */}
        <div className={cn("space-y-1", peer ? "hidden md:block" : "block")}>
          {conversations.map((conversation) => (
            <button
              key={conversation.key}
              type="button"
              onClick={() => {
                setPeer(conversation.key);
                setUnread((prev) => ({ ...prev, [conversation.key]: 0 }));
              }}
              className={cn(
                "flex w-full items-center gap-2 rounded-md border p-2 text-left transition-colors",
                peer === conversation.key ? "border-primary/50 bg-primary/5" : "hover:bg-accent",
              )}
            >
              <Avatar className="h-8 w-8 shrink-0">
                {conversation.avatar ? <AvatarImage src={conversation.avatar} alt="" /> : null}
                <AvatarFallback className="text-[11px]">
                  {conversation.key === "general" ? <Hash className="h-3.5 w-3.5" /> : initials(conversation.name)}
                </AvatarFallback>
              </Avatar>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium">{conversation.name}</span>
                <span className="block truncate text-[11px] text-muted-foreground">{conversation.sub}</span>
              </span>
              {(unread[conversation.key] ?? 0) > 0 && (
                <span className="shrink-0 rounded-full bg-primary px-1.5 text-[10px] font-semibold text-primary-foreground">
                  {unread[conversation.key]}
                </span>
              )}
            </button>
          ))}
        </div>

        {/* Fil */}
        <div
          className={cn(
            "h-[calc(100dvh-16rem)] min-h-[320px] flex-col rounded-lg border bg-card md:h-[65vh]",
            peer ? "flex" : "hidden md:flex",
          )}
        >
          <div className="flex items-center gap-2 border-b px-3 py-2">
            <Button
              size="icon"
              variant="ghost"
              className="h-8 w-8 md:hidden"
              onClick={() => setPeer(null)}
              aria-label="Retour aux conversations"
            >
              <ArrowLeft className="h-4 w-4" />
            </Button>
            <MessageSquare className="h-4 w-4 text-primary" />
            <span className="min-w-0 flex-1 truncate text-sm font-medium">{titre}</span>
          </div>

          <div className="flex-1 space-y-2 overflow-y-auto p-3">
            {!peer && (
              <p className="py-10 text-center text-xs text-muted-foreground">
                Choisissez une conversation à gauche.
              </p>
            )}
            {peer && thread.length === 0 && (
              <p className="py-8 text-center text-xs text-muted-foreground">
                Aucun message. Écrivez le premier.
              </p>
            )}
            {thread.map((message, index) => {
              const mine = message.sender_id === me;
              const sender = byId.get(message.sender_id);
              const previous = thread[index - 1];
              const newDay =
                !previous || jour(previous.created_at) !== jour(message.created_at);

              return (
                <div key={message.id}>
                  {newDay && (
                    <div className="my-2 text-center text-[10px] uppercase tracking-wide text-muted-foreground">
                      {jour(message.created_at)}
                    </div>
                  )}
                  <div className={cn("flex", mine ? "justify-end" : "justify-start")}>
                    <div
                      className={cn(
                        "max-w-[85%] rounded-lg px-3 py-1.5 text-sm",
                        mine ? "bg-primary text-primary-foreground" : "bg-muted",
                      )}
                    >
                      {!mine && peer === "general" && (
                        <div className="mb-0.5 text-[10px] font-semibold opacity-70">
                          {nameOf(sender)}
                        </div>
                      )}
                      <div className="whitespace-pre-wrap break-words">{message.body}</div>
                      <div className={cn("mt-0.5 text-[10px]", mine ? "opacity-70" : "text-muted-foreground")}>
                        {heure(message.created_at)}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
            <div ref={endRef} />
          </div>

          <div className="flex items-end gap-2 border-t p-2">
            <textarea
              value={text}
              onChange={(event) => setText(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.shiftKey) {
                  event.preventDefault();
                  void send();
                }
              }}
              rows={1}
              data-tour="messages-composer"
              placeholder="Écrire un message…"
              className="max-h-24 min-h-9 flex-1 resize-y rounded-md border border-input bg-background px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
            <Button size="icon" onClick={() => void send()} disabled={!text.trim()} aria-label="Envoyer">
              <Send className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
