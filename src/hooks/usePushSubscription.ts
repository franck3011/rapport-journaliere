import { useCallback, useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import {
  getPushPublicKey,
  removePushSubscription,
  savePushSubscription,
} from "@/lib/push.functions";

function base64ToUint8Array(base64: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const normalized = (base64 + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(normalized);
  const buffer = new ArrayBuffer(raw.length);
  const output = new Uint8Array(buffer);
  for (let i = 0; i < raw.length; i += 1) output[i] = raw.charCodeAt(i);
  return output;
}

/**
 * Abonnement aux notifications push.
 *
 * Permet de recevoir les alertes même quand l'application est fermée.
 * Sur iPhone, cela fonctionne uniquement si l'application a été ajoutée à
 * l'écran d'accueil (iOS 16.4 et suivants).
 */
export function usePushSubscription() {
  const keyFn = useServerFn(getPushPublicKey);
  const saveFn = useServerFn(savePushSubscription);
  const removeFn = useServerFn(removePushSubscription);

  const [supported, setSupported] = useState(false);
  const [permission, setPermission] = useState<NotificationPermission>("default");
  const [subscribed, setSubscribed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const ok =
      typeof window !== "undefined" &&
      "serviceWorker" in navigator &&
      "PushManager" in window &&
      "Notification" in window;
    setSupported(ok);
    if (ok) setPermission(Notification.permission);
  }, []);

  // État initial : déjà abonné ?
  useEffect(() => {
    if (!supported) return;
    void (async () => {
      try {
        const registration = await navigator.serviceWorker.getRegistration();
        const existing = await registration?.pushManager.getSubscription();
        setSubscribed(Boolean(existing));
      } catch {
        setSubscribed(false);
      }
    })();
  }, [supported]);

  const subscribe = useCallback(async () => {
    setError(null);
    if (!supported) {
      setError("Ce navigateur ne prend pas en charge les notifications.");
      return;
    }

    setBusy(true);
    try {
      const permissionResult = await Notification.requestPermission();
      setPermission(permissionResult);
      if (permissionResult !== "granted") {
        setError("Notifications refusées dans les réglages du navigateur.");
        return;
      }

      const { key } = await keyFn();
      if (!key) {
        setError("Clé publique absente côté serveur (VAPID_PUBLIC_KEY).");
        return;
      }

      const registration = await navigator.serviceWorker.ready;
      const subscription =
        (await registration.pushManager.getSubscription()) ??
        (await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: base64ToUint8Array(key),
        }));

      const raw = subscription.toJSON();
      await saveFn({
        data: {
          endpoint: subscription.endpoint,
          p256dh: raw.keys?.p256dh ?? "",
          auth: raw.keys?.auth ?? "",
          userAgent: navigator.userAgent.slice(0, 300),
        },
      });

      setSubscribed(true);
    } catch (e: any) {
      setError(e?.message ?? "Abonnement impossible.");
    } finally {
      setBusy(false);
    }
  }, [keyFn, saveFn, supported]);

  const unsubscribe = useCallback(async () => {
    setBusy(true);
    try {
      const registration = await navigator.serviceWorker.getRegistration();
      const subscription = await registration?.pushManager.getSubscription();
      if (subscription) {
        await removeFn({ data: { endpoint: subscription.endpoint } });
        await subscription.unsubscribe();
      }
      setSubscribed(false);
    } catch (e: any) {
      setError(e?.message ?? "Désabonnement impossible.");
    } finally {
      setBusy(false);
    }
  }, [removeFn]);

  return { supported, permission, subscribed, busy, error, subscribe, unsubscribe };
}
