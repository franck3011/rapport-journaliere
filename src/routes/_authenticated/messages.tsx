import { useEffect, useMemo, useRef, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { ArrowLeft, Hash, Paperclip, Send, Check, FileText, Loader2, Smile } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { cn } from "@/lib/utils";
import { validateUpload } from "@/lib/upload-validation";
import { supabase } from "@/integrations/supabase/client";
import { MessagesBell } from "@/components/MessagesBell";
import { useUnreadMessages } from "@/hooks/useUnreadMessages";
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

/** Heure courte façon messagerie : aujourd'hui → 14:32, sinon → 03/12. */
const heureCourte = (value: string) => {
  const date = new Date(value);
  const now = new Date();
  const sameDay = date.toDateString() === now.toDateString();
  return sameDay
    ? heure(value)
    : date.toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit" });
};

/**
 * Module Discussion, présentation type messagerie mobile.
 *
 * Liste des conversations avec dernier message et compteur, fil en bulles,
 * séparateurs de date et barre de saisie arrondie.
 */
/**
 * Hauteur réellement visible.
 *
 * Sur téléphone, le clavier réduit la zone visible sans redimensionner la page :
 * on suit `visualViewport` pour que la barre de saisie reste au-dessus du clavier.
 */
function useVisibleHeight() {
  const [size, setSize] = useState<{ height: number; top: number } | null>(null);

  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    const update = () => setSize({ height: viewport.height, top: viewport.offsetTop });
    update();
    viewport.addEventListener("resize", update);
    viewport.addEventListener("scroll", update);
    return () => {
      viewport.removeEventListener("resize", update);
      viewport.removeEventListener("scroll", update);
    };
  }, []);

  return size;
}
function MessagesPage() {
  const qc = useQueryClient();
  const [me, setMe] = useState<string | null>(null);
  const [peer, setPeer] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [uploading, setUploading] = useState(false);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const [unread, setUnread] = useState<Record<string, number>>({});
  const endRef = useRef<HTMLDivElement>(null);
  const viewport = useVisibleHeight();
  const headerRef = useRef<HTMLElement | null>(null);
  const [topOffset, setTopOffset] = useState(56);
  const { markRead } = useUnreadMessages();
  const pushFn = useServerFn(pushNewMessage);

  // L'en-tête reste visible : le fil démarre sous lui.
  useEffect(() => {
    if (!peer) return;
    const measure = () => {
      const rect = headerRef.current?.getBoundingClientRect();
      setTopOffset(rect ? Math.round(rect.bottom + 8) : 56);
    };
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [peer]);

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
        .limit(500);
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

  // Dernier message de chaque conversation, pour la liste.
  const lastByKey = useMemo(() => {
    const map = new Map<string, Msg>();
    for (const message of messages) {
      const key = message.recipient_id
        ? message.sender_id === me
          ? message.recipient_id
          : message.sender_id
        : "general";
      map.set(key, message);
    }
    return map;
  }, [messages, me]);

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

    void pushFn({ data: { messageId: data.id } }).catch(() => undefined);
  }

  /** Envoie une pièce jointe : le fichier part dans le stockage, un message porte le lien. */
  async function sendFile(file: File) {
    if (!companyId || !me || !peer) return;
    // Contrôle du format réel (magic numbers), pas seulement du nom de fichier.
    const check = await validateUpload(file, "company-assets");
    if (!check.ok) {
      toast.error(check.reason);
      return;
    }

    setUploading(true);
    try {
      const safe = file.name.replace(/[^a-zA-Z0-9._-]/g, "-").slice(-60);
      const path = `${companyId}/chat/${Date.now()}-${safe}`;
      const { error: upError } = await supabase.storage
        .from("company-assets")
        .upload(path, file, { contentType: check.sniffedMime, upsert: true });
      if (upError) throw new Error(upError.message);

      const { data: pub } = supabase.storage.from("company-assets").getPublicUrl(path);
      const body = pub.publicUrl;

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
      if (error) throw new Error(error.message);

      qc.setQueryData<Msg[]>(["company-chat-messages", companyId], (old = []) =>
        old.some((m) => m.id === data.id) ? old : [...old, data as Msg],
      );
      void pushFn({ data: { messageId: data.id } }).catch(() => undefined);
    } catch (error: any) {
      toast.error(error?.message ?? "Envoi du fichier impossible");
    } finally {
      setUploading(false);
    }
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

  const conversations = [
    { key: "general", name: "Salon général", avatar: null as string | null, sub: `${companyName}` },
    ...others.map((c) => ({
      key: c.user_id,
      name: nameOf(c),
      avatar: c.avatar_url,
      sub: "Conversation privée",
    })),
  ].sort((a, b) => {
    const ta = lastByKey.get(a.key)?.created_at ?? "";
    const tb = lastByKey.get(b.key)?.created_at ?? "";
    return tb.localeCompare(ta);
  });

  return (
    <div className="mx-auto w-full max-w-6xl space-y-4 p-4 sm:space-y-6 sm:p-6 lg:p-8">
      <header ref={headerRef as any} className="flex flex-wrap items-center gap-2">
        <h1 className="min-w-0 text-xl font-semibold tracking-tight sm:text-2xl">Discussion</h1>
        <span className="text-xs text-muted-foreground">{companyName}</span>
        <span data-tour="messages-bell" className="inline-flex">
          <MessagesBell />
        </span>
      </header>

      <div className="overflow-hidden rounded-xl border bg-card md:grid md:grid-cols-[320px_1fr]">
        {/* ---------- Liste des conversations ---------- */}
        <div className={cn("md:block md:max-h-[70vh] md:overflow-y-auto md:border-r", peer ? "hidden" : "block")}>
          {conversations.map((conversation) => {
            const last = lastByKey.get(conversation.key);
            const count = unread[conversation.key] ?? 0;
            const isActive = peer === conversation.key;

            return (
              <button
                key={conversation.key}
                type="button"
                onClick={() => {
                  setPeer(conversation.key);
                  setUnread((prev) => ({ ...prev, [conversation.key]: 0 }));
                }}
                className={cn(
                  "flex w-full items-center gap-3 border-b px-3 py-3 text-left transition-colors last:border-b-0",
                  isActive ? "bg-primary/5" : "hover:bg-accent/60",
                )}
              >
                <Avatar className="h-11 w-11 shrink-0">
                  {conversation.avatar ? <AvatarImage src={conversation.avatar} alt="" /> : null}
                  <AvatarFallback className="text-xs">
                    {conversation.key === "general" ? <Hash className="h-4 w-4" /> : initials(conversation.name)}
                  </AvatarFallback>
                </Avatar>

                <span className="min-w-0 flex-1">
                  <span className="flex items-baseline justify-between gap-2">
                    <span className="truncate text-sm font-semibold">{conversation.name}</span>
                    {last && (
                      <span className={cn("shrink-0 text-[11px]", count > 0 ? "text-primary" : "text-muted-foreground")}>
                        {heureCourte(last.created_at)}
                      </span>
                    )}
                  </span>
                  <span className="mt-0.5 flex items-center gap-2">
                    <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground">
                      {last
                        ? `${last.sender_id === me ? "Vous : " : ""}${last.body}`
                        : conversation.sub}
                    </span>
                    {count > 0 && (
                      <span className="flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-primary px-1.5 text-[10px] font-bold text-primary-foreground">
                        {count > 99 ? "99+" : count}
                      </span>
                    )}
                  </span>
                </span>
              </button>
            );
          })}
        </div>

        {/* ---------- Fil ---------- */}
        <div
          className={cn(
            "flex-col bg-background md:flex md:h-[70vh] md:min-h-[420px]",
            peer
              ? "fixed inset-x-0 z-[60] flex shadow-xl md:static md:z-auto md:shadow-none"
              : "hidden md:flex",
          )}
          style={
            peer && viewport && typeof window !== "undefined" && window.innerWidth < 768
              ? {
                  // Le fil démarre sous l'en-tête, qui reste visible.
                  top: topOffset,
                  height: Math.max(240, viewport.top + viewport.height - topOffset),
                }
              : undefined
          }
        >
          <div className="flex items-center gap-2 border-b bg-card px-3 py-2">
            <Button
              size="icon"
              variant="ghost"
              className="h-8 w-8 md:hidden"
              onClick={() => setPeer(null)}
              aria-label="Retour aux conversations"
            >
              <ArrowLeft className="h-4 w-4" />
            </Button>
            {peer === "general" ? (
              <Avatar className="h-8 w-8">
                <AvatarFallback className="text-[11px]">
                  <Hash className="h-3.5 w-3.5" />
                </AvatarFallback>
              </Avatar>
            ) : (
              <Avatar className="h-8 w-8">
                {peerC?.avatar_url ? <AvatarImage src={peerC.avatar_url} alt="" /> : null}
                <AvatarFallback className="text-[11px]">{initials(titre)}</AvatarFallback>
              </Avatar>
            )}
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-semibold">{titre}</span>
              <span className="block truncate text-[11px] text-muted-foreground">{companyName}</span>
            </span>
          </div>

          <div className="flex-1 space-y-1 overflow-y-auto px-3 py-3">
            {!peer && (
              <p className="py-10 text-center text-xs text-muted-foreground">
                Choisissez une conversation à gauche.
              </p>
            )}
            {peer && thread.length === 0 && (
              <p className="py-10 text-center text-xs text-muted-foreground">
                Aucun message. Écrivez le premier.
              </p>
            )}

            {thread.map((message, index) => {
              const mine = message.sender_id === me;
              const sender = byId.get(message.sender_id);
              const previous = thread[index - 1];
              const newDay = !previous || jour(previous.created_at) !== jour(message.created_at);

              return (
                <div key={message.id}>
                  {newDay && (
                    <div className="my-3 text-center">
                      <span className="rounded-full bg-card px-2.5 py-1 text-[10px] font-medium uppercase tracking-wide text-muted-foreground shadow-sm">
                        {jour(message.created_at)}
                      </span>
                    </div>
                  )}

                  <div className={cn("flex", mine ? "justify-end" : "justify-start")}>
                    <div
                      className={cn(
                        "relative max-w-[80%] rounded-2xl px-3 py-1.5 text-sm shadow-sm",
                        mine
                          ? "rounded-tr-sm bg-primary text-primary-foreground"
                          : "rounded-tl-sm bg-card text-foreground",
                      )}
                    >
                      {!mine && peer === "general" && (
                        <div className="mb-0.5 text-[11px] font-semibold text-primary">
                          {nameOf(sender)}
                        </div>
                      )}
                      {/\.(png|jpe?g|webp|gif)$/i.test(message.body) ? (
                        <a href={message.body} target="_blank" rel="noopener noreferrer" className="block">
                          <img
                            src={message.body}
                            alt="pièce jointe"
                            className="mb-1 max-h-56 w-auto max-w-full rounded-lg object-cover"
                          />
                        </a>
                      ) : /^https?:\/\//.test(message.body) ? (
                        <a
                          href={message.body}
                          target="_blank"
                          rel="noopener noreferrer"
                          className={cn(
                            "mb-1 flex items-center gap-2 rounded-md px-1 py-1 underline-offset-2 hover:underline",
                            mine ? "text-primary-foreground" : "text-primary",
                          )}
                        >
                          <FileText className="h-4 w-4 shrink-0" />
                          <span className="max-w-[180px] truncate">
                            {decodeURIComponent(message.body.split("/").pop() ?? "fichier")}
                          </span>
                        </a>
                      ) : (
                        <div className="whitespace-pre-wrap break-words pr-12">{message.body}</div>
                      )}
                      <span
                        className={cn(
                          "absolute bottom-1 right-2 flex items-center gap-0.5 text-[10px]",
                          mine ? "text-primary-foreground/70" : "text-muted-foreground",
                        )}
                      >
                        {heure(message.created_at)}
                        {mine && <Check className="h-3 w-3" />}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
            <div ref={endRef} />
          </div>

          {emojiOpen && (
            <div className="grid grid-cols-8 gap-1 border-t bg-card p-2 sm:grid-cols-10">
              {[
                "😀", "😁", "😂", "🤣", "😊", "😍", "😘", "😎",
                "🤔", "😐", "😴", "😢", "😭", "😡", "👍", "👎",
                "🙏", "👏", "💪", "🤝", "✅", "❌", "🔥", "⚡",
                "📌", "📎", "📄", "📅", "⏰", "💰", "📊", "🎯",
                "❤️", "🎉", "🚀", "💡", "⭐", "☎️", "📍", "🛠️",
              ].map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  className="rounded p-1 text-lg leading-none hover:bg-accent"
                  onClick={() => setText((prev) => prev + emoji)}
                >
                  {emoji}
                </button>
              ))}
            </div>
          )}
          <div className="flex items-end gap-2 border-t bg-card px-2 py-2">
            <input
              ref={fileRef}
              type="file"
              className="hidden"
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) void sendFile(file);
                event.target.value = "";
              }}
            />
            <Button
              size="icon"
              variant="ghost"
              className="h-10 w-10 shrink-0 rounded-full"
              onClick={() => fileRef.current?.click()}
              disabled={uploading || !peer}
              aria-label="Joindre un fichier"
            >
              {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Paperclip className="h-4 w-4" />}
            </Button>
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
              placeholder="Message"
              className="max-h-24 min-h-10 flex-1 resize-none rounded-2xl border border-input bg-background px-4 py-2.5 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
            <Button
              size="icon"
              variant="ghost"
              className="h-10 w-10 shrink-0 rounded-full"
              onClick={() => setEmojiOpen((value) => !value)}
              aria-label="Émojis"
            >
              <Smile className="h-4 w-4" />
            </Button>
            <Button
              size="icon"
              className="h-10 w-10 shrink-0 rounded-full"
              onClick={() => void send()}
              disabled={!text.trim()}
              aria-label="Envoyer"
            >
              <Send className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </div>

    </div>
  );
}
