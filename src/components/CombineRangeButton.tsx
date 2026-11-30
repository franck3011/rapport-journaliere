import { useState } from "react";
import { Layers } from "lucide-react";
import { format, subDays, subMonths, startOfWeek, endOfWeek, subWeeks, startOfMonth, endOfMonth } from "date-fns";
import { combinedReportRange } from "@/lib/combined-report-range";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { MonthlyReportButton } from "@/components/MonthlyReportButton";

const iso = (d: Date) => format(d, "yyyy-MM-dd");

/**
 * Un seul point d'entrée pour les rapports consolidés : jours, semaine ou mois.
 *
 * Remplace deux boutons distincts (« Combiner des jours », « Combiner 2 mois »)
 * qui encombraient la barre d'outils sans apporter d'option supplémentaire.
 */
export function CombineRangeButton({ label = "Combiner" }: { label?: string }) {
  const today = new Date();
  const [start, setStart] = useState(iso(startOfWeek(today, { weekStartsOn: 1 })));
  const [end, setEnd] = useState(iso(today));
  const [scope, setScope] = useState<"jours" | "semaine" | "mois">("jours");

  const range = combinedReportRange(start, end);

  function apply(next: "jours" | "semaine" | "mois") {
    setScope(next);
    if (next === "semaine") {
      setStart(iso(startOfWeek(today, { weekStartsOn: 1 })));
      setEnd(iso(today));
    } else if (next === "mois") {
      setStart(iso(startOfMonth(today)));
      setEnd(iso(today));
    }
  }

  const presets =
    scope === "mois"
      ? [
          { label: "Ce mois", s: startOfMonth(today), e: today },
          { label: "Mois dernier", s: startOfMonth(subMonths(today, 1)), e: endOfMonth(subMonths(today, 1)) },
          { label: "3 derniers mois", s: startOfMonth(subMonths(today, 2)), e: today },
        ]
      : scope === "semaine"
        ? [
            { label: "Cette semaine", s: startOfWeek(today, { weekStartsOn: 1 }), e: today },
            { label: "Semaine dernière", s: startOfWeek(subWeeks(today, 1), { weekStartsOn: 1 }), e: endOfWeek(subWeeks(today, 1), { weekStartsOn: 1 }) },
            { label: "7 derniers jours", s: subDays(today, 6), e: today },
          ]
        : [
            { label: "Aujourd'hui", s: today, e: today },
            { label: "7 derniers jours", s: subDays(today, 6), e: today },
            { label: "14 derniers jours", s: subDays(today, 13), e: today },
          ];

  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="outline">
          <Layers className="mr-2 h-4 w-4" />
          {label}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Combiner plusieurs jours</DialogTitle>
        </DialogHeader>

        <div className="flex gap-2">
          {(["jours", "semaine", "mois"] as const).map((option) => (
            <Button
              key={option}
              size="sm"
              variant={scope === option ? "default" : "outline"}
              onClick={() => apply(option)}
              className="flex-1 capitalize"
            >
              {option}
            </Button>
          ))}
        </div>

        <div className="flex flex-wrap gap-2">
          {presets.map((preset) => (
            <Button
              key={preset.label}
              size="sm"
              variant="secondary"
              onClick={() => {
                setStart(iso(preset.s));
                setEnd(iso(preset.e));
              }}
            >
              {preset.label}
            </Button>
          ))}
        </div>

        <div className="grid grid-cols-2 gap-3">
          <label className="space-y-1 text-sm font-medium">
            Du
            <Input type="date" value={start} max={iso(today)} onChange={(event) => setStart(event.target.value)} />
          </label>
          <label className="space-y-1 text-sm font-medium">
            Au
            <Input type="date" value={end} max={iso(today)} onChange={(event) => setEnd(event.target.value)} />
          </label>
        </div>

        <p className="text-sm text-muted-foreground">
          {range
            ? `${range.days} jour${range.days > 1 ? "s" : ""} couvert${range.days > 1 ? "s" : ""}. Toute l'activité de la période sera reprise.`
            : "Renseignez deux dates valides."}
        </p>

        {range ? (
          <MonthlyReportButton monthKey={range.start.slice(0, 7)} range={range} label="Générer le rapport" />
        ) : (
          <Button disabled>Générer le rapport</Button>
        )}
      </DialogContent>
    </Dialog>
  );
}
