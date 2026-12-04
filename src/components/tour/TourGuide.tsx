import { useCallback, useEffect, useMemo, useState } from "react";
import { useLocation } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { ArrowLeft, ArrowRight, Check, MoveDown, MoveLeft, MoveRight, MoveUp, X } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  isTourDone,
  markTourDone,
  tourForPath,
  TOURS,
  TOUR_START_EVENT,
  type TourStep,
} from "./tour-steps";

type Rect = { top: number; left: number; width: number; height: number };

const PAD = 6;

/**
 * Guide pas-à-pas avec flèches.
 *
 * Chaque étape met en évidence un élément (`data-tour`) et affiche une bulle
 * explicative. Une étape dont la cible est absente de la page est ignorée, ce
 * qui permet de définir un parcours unique pour bureau et mobile.
 */
export function TourGuide() {
  const location = useLocation();
  const [userId, setUserId] = useState<string | null>(null);
  const [tourId, setTourId] = useState<string | null>(null);
  const [stepIndex, setStepIndex] = useState(0);
  const [rect, setRect] = useState<Rect | null>(null);

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => setUserId(data.user?.id ?? null));
  }, []);

  const tour = useMemo(() => tourForPath(location.pathname), [location.pathname]);

  // Démarrage à la demande depuis le module Guide.
  useEffect(() => {
    const handler = (event: Event) => {
      const forced = (event as CustomEvent<string>).detail;
      if (forced) {
        setTourId(forced);
        setStepIndex(0);
      }
    };
    window.addEventListener(TOUR_START_EVENT, handler);
    return () => window.removeEventListener(TOUR_START_EVENT, handler);
  }, []);

  // Démarre le guide de la page si ce n'est pas déjà fait.
  useEffect(() => {
    if (!userId || !tour) return;
    if (isTourDone(userId, tour.id)) return;
    const timer = setTimeout(() => {
      setTourId(tour.id);
      setStepIndex(0);
    }, 700); // laisse la page se dessiner
    return () => clearTimeout(timer);
  }, [userId, tour, location.pathname]);

  const steps: TourStep[] = useMemo(() => {
    if (!tourId) return [];
    const definition = TOURS.find((item) => item.id === tourId);
    return definition?.steps ?? [];
  }, [tour, tourId]);

  const measured = useCallback((step: TourStep | undefined): Rect | null => {
    if (!step) return null;
    const element = document.querySelector<HTMLElement>(`[data-tour="${step.target}"]`);
    if (!element) return null;
    const box = element.getBoundingClientRect();
    return { top: box.top, left: box.left, width: box.width, height: box.height };
  }, []);

  // Mesure la cible de l'étape courante, et saute les étapes sans cible.
  useEffect(() => {
    if (!tourId) return;

    let cancelled = false;
    const tick = () => {
      if (cancelled) return;
      const step = steps[stepIndex];
      if (!step) {
        finish();
        return;
      }
      const next = measured(step);
      if (!next) {
        // cible absente sur cette page : on passe à la suite
        if (stepIndex + 1 < steps.length) setStepIndex((index) => index + 1);
        else finish();
        return;
      }
      setRect(next);
    };

    tick();
    window.addEventListener("resize", tick);
    window.addEventListener("scroll", tick, true);
    return () => {
      cancelled = true;
      window.removeEventListener("resize", tick);
      window.removeEventListener("scroll", tick, true);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tourId, stepIndex, steps, measured]);

  function finish() {
    if (userId && tourId) markTourDone(userId, tourId);
    setTourId(null);
    setRect(null);
    setStepIndex(0);
  }

  if (!tourId || !rect || !steps[stepIndex]) return null;

  const step = steps[stepIndex];
  const isLast = stepIndex === steps.length - 1;
  const placement = step.placement ?? "bottom";

  const arrowSize = 34;
  const arrowStyle: React.CSSProperties = (() => {
    switch (placement) {
      case "right":
        return { top: rect.top + rect.height / 2 - arrowSize / 2, left: rect.left - arrowSize - 4 };
      case "left":
        return { top: rect.top + rect.height / 2 - arrowSize / 2, left: rect.left + rect.width + 4 };
      case "top":
        return { top: rect.top + rect.height + 4, left: rect.left + rect.width / 2 - arrowSize / 2 };
      default:
        return { top: rect.top - arrowSize - 22, left: rect.left + rect.width / 2 - arrowSize / 2 };
    }
  })();
  const bubbleStyle: React.CSSProperties = (() => {
    const width = Math.min(320, window.innerWidth - 24);
    switch (placement) {
      case "right":
        return {
          width,
          top: Math.max(12, Math.min(rect.top, window.innerHeight - 220)),
          left: Math.min(rect.left + rect.width + 14, window.innerWidth - width - 12),
        };
      case "left":
        return {
          width,
          top: Math.max(12, Math.min(rect.top, window.innerHeight - 220)),
          left: Math.max(12, rect.left - width - 14),
        };
      case "top":
        return {
          width,
          top: Math.max(12, rect.top - 180),
          left: Math.max(12, Math.min(rect.left, window.innerWidth - width - 12)),
        };
      default:
        return {
          width,
          top: Math.min(rect.top + rect.height + 14, window.innerHeight - 220),
          left: Math.max(12, Math.min(rect.left, window.innerWidth - width - 12)),
        };
    }
  })();

  return (
    <>
      <style>{`
        @keyframes tourPulse {
          0% { opacity: 0.85; transform: scale(1); }
          70% { opacity: 0; transform: scale(1.07); }
          100% { opacity: 0; transform: scale(1.07); }
        }
        .tour-pulse { animation: tourPulse 1.6s ease-out infinite; }
        @keyframes tourBob {
          0%, 100% { transform: translateY(0); }
          50% { transform: translateY(-5px); }
        }
        .tour-pointer { animation: tourBob 1.2s ease-in-out infinite; }
      `}</style>

      {/* halo : assombrit tout sauf la cible, qui reste cliquable */}
      <div className="pointer-events-none fixed inset-0 z-[70]" aria-hidden>
        <div
          className="absolute rounded-xl ring-[3px] ring-primary transition-all duration-200 tour-target"
          style={{
            top: rect.top - PAD,
            left: rect.left - PAD,
            width: rect.width + PAD * 2,
            height: rect.height + PAD * 2,
            boxShadow: "0 0 0 9999px rgba(15, 23, 42, 0.62)",
          }}
        />

        <div
          className="tour-pulse pointer-events-none absolute rounded-xl border-2 border-primary"
          style={{
            top: rect.top - PAD,
            left: rect.left - PAD,
            width: rect.width + PAD * 2,
            height: rect.height + PAD * 2,
          }}
        />

        <div className="absolute z-[72] tour-pointer" style={arrowStyle}>
          <div className="flex flex-col items-center gap-1">
            {placement === "right" ? (
              <MoveLeft className="h-7 w-7 text-primary drop-shadow" />
            ) : placement === "left" ? (
              <MoveRight className="h-7 w-7 text-primary drop-shadow" />
            ) : placement === "top" ? (
              <MoveDown className="h-7 w-7 text-primary drop-shadow" />
            ) : (
              <MoveUp className="h-7 w-7 text-primary drop-shadow" />
            )}
            <span className="whitespace-nowrap rounded-full bg-primary px-2 py-0.5 text-[10px] font-semibold text-primary-foreground shadow">
              Cliquez ici
            </span>
          </div>
        </div>
      </div>

      {/* bulle */}
      <div
        className="fixed z-[71] rounded-lg border bg-background p-3 shadow-xl"
        style={bubbleStyle}
        role="dialog"
        aria-live="polite"
      >
        <div className="mb-1 flex items-start justify-between gap-2">
          <p className="text-sm font-semibold">{step.title}</p>
          <button
            type="button"
            onClick={finish}
            aria-label="Fermer le guide"
            className="rounded p-0.5 text-muted-foreground hover:bg-accent"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>

        <p className="text-xs leading-relaxed text-muted-foreground">{step.text}</p>

        <div className="mt-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1">
            {steps.map((_, index) => (
              <span
                key={index}
                className={cn(
                  "h-1.5 w-1.5 rounded-full",
                  index === stepIndex ? "bg-primary" : "bg-muted-foreground/30",
                )}
              />
            ))}
          </div>

          <div className="flex items-center gap-1">
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setStepIndex((index) => Math.max(0, index - 1))}
              disabled={stepIndex === 0}
            >
              <ArrowLeft className="h-3.5 w-3.5" />
            </Button>
            <Button
              size="sm"
              onClick={() => (isLast ? finish() : setStepIndex((index) => index + 1))}
            >
              {isLast ? (
                <>
                  Terminer
                  <Check className="ml-1 h-3.5 w-3.5" />
                </>
              ) : (
                <>
                  Suivant
                  <ArrowRight className="ml-1 h-3.5 w-3.5" />
                </>
              )}
            </Button>
          </div>
        </div>

        <p className="mt-2 text-center text-[10px] text-muted-foreground">
          {stepIndex + 1} / {steps.length}
        </p>
      </div>
    </>
  );
}
