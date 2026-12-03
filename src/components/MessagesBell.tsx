import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Mail } from "lucide-react";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  listMyNotifications,
  markAllNotificationsRead,
} from "@/lib/notifications.functions";

/**
 * Enveloppe de la messagerie : nombre de messages non lus.
 *
 * Le compteur vient des notifications de type `chat_message`, créées par un
 * déclencheur en base à chaque message reçu. Il est donc juste même si
 * l'application n'était pas ouverte au moment de l'envoi.
 */
export function MessagesBell({ collapsed = false }: { collapsed?: boolean }) {
  const [open, setOpen] = useState(false);
  const qc = useQueryClient();
  const listFn = useServerFn(listMyNotifications);
  const readAllFn = useServerFn(markAllNotificationsRead);

  const { data: items = [] } = useQuery({
    queryKey: ["notifications"],
    queryFn: () => listFn(),
    refetchInterval: 30_000,
    staleTime: 15_000,
  });

  const messages = items.filter((item) => (item as any).type === "chat_message");
  const unread = messages.filter((item) => !item.read_at);
  const count = unread.length;

  async function openList() {
    setOpen(true);
    if (count > 0) {
      await readAllFn();
      await qc.invalidateQueries({ queryKey: ["notifications"] });
    }
  }

  return (
    <Popover open={open} onOpenChange={(next) => (next ? void openList() : setOpen(false))}>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="relative h-9 w-9"
          aria-label={count > 0 ? `${count} message(s) non lu(s)` : "Messagerie"}
        >
          <Mail className="h-4 w-4" />
          {count > 0 && (
            <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-bold text-primary-foreground">
              {count > 9 ? "9+" : count}
            </span>
          )}
        </Button>
      </PopoverTrigger>

      <PopoverContent align="end" className={cn("w-80 p-0", collapsed && "w-72")}>
        <div className="flex items-center justify-between border-b px-3 py-2">
          <span className="text-sm font-medium">Messages</span>
          <Button asChild size="sm" variant="ghost" onClick={() => setOpen(false)}>
            <Link to="/messages">Ouvrir</Link>
          </Button>
        </div>

        <div className="max-h-72 overflow-y-auto">
          {messages.length === 0 && (
            <p className="px-3 py-6 text-center text-xs text-muted-foreground">
              Aucun message reçu.
            </p>
          )}
          {messages.slice(0, 12).map((item) => (
            <Link
              key={item.id}
              to="/messages"
              onClick={() => setOpen(false)}
              className="block border-b px-3 py-2 last:border-b-0 hover:bg-accent"
            >
              <div className="truncate text-sm font-medium">{item.title}</div>
              {item.body && (
                <div className="truncate text-xs text-muted-foreground">{item.body}</div>
              )}
            </Link>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  );
}
