import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { Mail } from "lucide-react";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useUnreadMessages } from "@/hooks/useUnreadMessages";

/**
 * Enveloppe de la messagerie : nombre de messages non lus.
 *
 * Le comptage se fait sur les messages eux-mêmes, pas sur les notifications :
 * il reste juste même si les déclencheurs SQL ne sont pas installés.
 */
export function MessagesBell({ collapsed = false }: { collapsed?: boolean }) {
  const [open, setOpen] = useState(false);
  const { count, conversations, messages, markRead } = useUnreadMessages();

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) markRead();
      }}
    >
      <span className="inline-flex items-center gap-1.5">
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="relative h-9 w-9"
          aria-label={count > 0 ? `${count} message(s) non lu(s)` : "Messagerie"}
        >
          <Mail className="h-4 w-4" />
          {count > 0 && (
            <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-bold text-primary-foreground">
              {count > 99 ? "99+" : count}
            </span>
          )}
        </Button>
      </PopoverTrigger>
      {conversations > 0 && (
        <span
          className="inline-flex h-5 min-w-5 items-center justify-center rounded-full border border-primary/40 px-1.5 text-[10px] font-semibold text-primary"
          title={`${conversations} conversation(s) avec des messages non lus`}
        >
          {conversations}
        </span>
      )}
      </span>

      <PopoverContent
        align="end"
        side="bottom"
        sideOffset={8}
        collisionPadding={12}
        avoidCollisions
        className="w-80 max-w-[calc(100vw-1.5rem)] p-0"
      >
        <div className="flex items-center justify-between border-b px-3 py-2">
          <span className="text-sm font-medium">
            {count} message{count > 1 ? "s" : ""} · {conversations} conversation{conversations > 1 ? "s" : ""}
          </span>
          <Button asChild size="sm" variant="ghost" onClick={() => setOpen(false)}>
            <Link to="/messages">Ouvrir</Link>
          </Button>
        </div>

        <div className="max-h-72 overflow-y-auto">
          {messages.length === 0 && (
            <p className="px-3 py-6 text-center text-xs text-muted-foreground">
              Aucun message non lu.
            </p>
          )}
          {messages.slice(0, 12).map((message) => (
            <Link
              key={message.id}
              to="/messages"
              onClick={() => setOpen(false)}
              className="block border-b px-3 py-2 last:border-b-0 hover:bg-accent"
            >
              <div className="truncate text-sm">{message.body}</div>
              <div className="text-[11px] text-muted-foreground">
                {new Date(message.created_at).toLocaleString("fr-FR", {
                  day: "2-digit",
                  month: "2-digit",
                  hour: "2-digit",
                  minute: "2-digit",
                })}
              </div>
            </Link>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  );
}
