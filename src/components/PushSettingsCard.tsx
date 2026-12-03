import { usePushSubscription } from "@/hooks/usePushSubscription";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { BellRing, BellOff, Loader2, Smartphone } from "lucide-react";

/**
 * Activation des notifications même application fermée.
 *
 * Sur iPhone, l'application doit d'abord être ajoutée à l'écran d'accueil :
 * Safari n'autorise les notifications web que dans ce mode.
 */
export function PushSettingsCard() {
  const { supported, permission, subscribed, busy, error, subscribe, unsubscribe } =
    usePushSubscription();

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base">
          <BellRing className="h-4 w-4 text-primary" />
          Notifications
        </CardTitle>
        <CardDescription>
          Recevez les messages et les affectations même lorsque l'application est fermée.
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-3">
        {!supported && (
          <p className="text-sm text-muted-foreground">
            Ce navigateur ne prend pas en charge les notifications. Sur iPhone, ajoutez
            d'abord DailyBrief à l'écran d'accueil via le bouton Partager de Safari.
          </p>
        )}

        {supported && (
          <>
            <div className="flex flex-wrap items-center gap-2">
              {subscribed ? (
                <Button variant="outline" onClick={() => void unsubscribe()} disabled={busy}>
                  {busy ? (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  ) : (
                    <BellOff className="mr-2 h-4 w-4" />
                  )}
                  Désactiver les notifications
                </Button>
              ) : (
                <Button onClick={() => void subscribe()} disabled={busy}>
                  {busy ? (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  ) : (
                    <BellRing className="mr-2 h-4 w-4" />
                  )}
                  Activer les notifications
                </Button>
              )}

              <span className="text-xs text-muted-foreground">
                {subscribed
                  ? "Activées sur ce navigateur"
                  : permission === "denied"
                    ? "Bloquées dans le navigateur"
                    : "Non activées"}
              </span>
            </div>

            {error && <p className="text-xs text-destructive">{error}</p>}

            <div className="flex items-start gap-2 rounded-md border border-dashed p-2 text-xs text-muted-foreground">
              <Smartphone className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>
                Sur iPhone : Safari → Partager → « Sur l'écran d'accueil », puis ouvrez
                l'application depuis l'icône et activez les notifications ici.
              </span>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
