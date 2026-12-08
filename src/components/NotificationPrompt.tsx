import { useEffect, useState } from "react";
import { useLocation } from "@tanstack/react-router";
import { BellRing, Loader2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { usePushSubscription } from "@/hooks/usePushSubscription";
import { supabase } from "@/integrations/supabase/client";

const dismissKey = (userId: string) => `dailybrief:push-prompt:${userId}`;

/**
 * Invitation à activer les notifications, à la première visite.
 *
 * S'affiche en bas de l'écran, au-dessus de la navigation. Une fois acceptée
 * ou écartée, elle ne revient plus (mémorisé par utilisateur).
 */
export function NotificationPrompt() {
  const { supported, subscribed, busy, subscribe } = usePushSubscription();
  const location = useLocation();
  const [visible, setVisible] = useState(false);
  const [userId, setUserId] = useState<string | null>(null);

  useEffect(() => {
    void (async () => {
      const { data } = await supabase.auth.getUser();
      const id = data.user?.id ?? null;
      setUserId(id);
      if (!id) return;
      try {
        const dismissed = localStorage.getItem(dismissKey(id)) === "1";
        // On n'invite que si le navigateur n'a jamais été interrogé.
        setVisible(!dismissed && Notification.permission === "default");
      } catch {
        setVisible(Notification.permission === "default");
      }
    })();
  }, []);

  function close() {
    if (userId) {
      try {
        localStorage.setItem(dismissKey(userId), "1");
      } catch {
        // sans stockage, l'invitation reviendra
      }
    }
    setVisible(false);
  }

  // Pas d'invitation par-dessus la messagerie ni les pages plein écran.
  const hiddenRoute = location.pathname.startsWith("/messages");

  if (!visible || !supported || subscribed || hiddenRoute) return null;

  return (
    <div className="fixed inset-x-2 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-50 mx-auto max-w-md rounded-xl border bg-card p-3 shadow-lg md:bottom-4">
      <div className="flex items-start gap-2">
        <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/10">
          <BellRing className="h-4 w-4 text-primary" />
        </span>

        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium">Activer les notifications</p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Messages et affectations, même application fermée.
            {/iPhone|iPad/i.test(navigator.userAgent) &&
              " Sur iPhone : Partage → « Sur l'écran d'accueil », puis ouvrez l'application depuis l'icône."}
          </p>

          <div className="mt-2 flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              onClick={async () => {
                await subscribe();
                close();
              }}
              disabled={busy}
            >
              {busy ? (
                <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
              ) : (
                <BellRing className="mr-1.5 h-3.5 w-3.5" />
              )}
              Activer
            </Button>
            <Button size="sm" variant="ghost" onClick={close}>
              Plus tard
            </Button>
          </div>
        </div>

        <button
          type="button"
          onClick={close}
          aria-label="Fermer"
          className="shrink-0 rounded p-0.5 text-muted-foreground hover:bg-accent"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
