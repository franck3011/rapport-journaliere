import { useEffect } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { upsertReport } from "@/lib/reports.functions";
import {
  adoptLegacyQueue,
  getLegacyQueueCount,
  listQueued,
  removeQueued,
} from "@/lib/offline/queue";

/**
 * Renvoie les rapports de l'utilisateur mis en attente hors connexion.
 * Les anciennes entrées sans propriétaire exigent une confirmation avant transfert.
 */
export function OfflineFlush({ userId }: { userId: string }) {
  const upsert = useServerFn(upsertReport);

  useEffect(() => {
    let busy = false;

    async function flush() {
      if (!userId || busy || (typeof navigator !== "undefined" && !navigator.onLine)) return;
      const items = listQueued(userId);
      if (items.length === 0) return;

      busy = true;
      let sent = 0;
      try {
        for (let index = items.length - 1; index >= 0; index--) {
          try {
            await upsert({ data: items[index].payload });
            removeQueued(userId, items[index].id);
            sent++;
          } catch {
            // on garde l'élément pour une prochaine tentative avec le même compte
          }
        }
      } finally {
        busy = false;
      }

      if (sent > 0) {
        toast.success(
          sent +
            " rapport" +
            (sent > 1 ? "s" : "") +
            " en attente " +
            (sent > 1 ? "ont" : "a") +
            " été envoyé" +
            (sent > 1 ? "s" : "") +
            ".",
        );
      }
    }

    const legacyCount = getLegacyQueueCount();
    if (legacyCount > 0) {
      let alreadyWarned = false;
      try {
        const warningKey = "dailybrief:legacy-queue-warning:" + userId;
        alreadyWarned = sessionStorage.getItem(warningKey) === "1";
        sessionStorage.setItem(warningKey, "1");
      } catch {
        // Le rappel fonctionne aussi si le stockage de session est indisponible.
      }

      if (!alreadyWarned) {
        const legacyMessage =
          legacyCount === 1
            ? "1 ancien rapport hors connexion n'a pas de compte associé."
            : legacyCount + " anciens rapports hors connexion n'ont pas de compte associé.";
        toast.warning(legacyMessage, {
          description:
            "Associez-les à votre compte actuel uniquement si vous reconnaissez ces rapports.",
          action: {
            label: "Associer à mon compte",
            onClick: () => {
              const adopted = adoptLegacyQueue(userId);
              if (adopted > 0) {
                toast.success(adopted + " rapport" + (adopted > 1 ? "s" : "") + " repris.");
                void flush();
              } else {
                toast.error("Impossible de récupérer ces rapports sur cet appareil.");
              }
            },
          },
          duration: 15000,
        });
      }
    }

    void flush();
    window.addEventListener("online", flush);
    return () => window.removeEventListener("online", flush);
  }, [upsert, userId]);

  return null;
}
