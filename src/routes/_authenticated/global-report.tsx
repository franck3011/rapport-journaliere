import { useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { listReports } from "@/lib/reports.functions";
import { toast } from "sonner";
import { format, startOfMonth, subDays } from "date-fns";
import { fr } from "date-fns/locale";
import {
  BarChart3,
  CalendarDays,
  CheckCircle2,
  ClipboardList,
  FileText,
  Globe2,
  Loader2,
  Package,
  Receipt,
  Target,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import {
  advanceAgentRun,
  getAgentRun,
  startAgentRun,
} from "@/lib/agents/agents.functions";

export const Route = createFileRoute("/_authenticated/global-report")({
  head: () => ({
    meta: [
      { title: "Rapport global — DailyBrief" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: GlobalReportPage,
});

type Source = "reports" | "projects" | "expenses" | "tasks" | "objectives" | "inventory" | "agenda";

const SOURCES: { key: Source; label: string; hint: string; icon: typeof FileText }[] = [
  { key: "reports", label: "Rapports", hint: "rapports journaliers de la période", icon: FileText },
  { key: "projects", label: "Projets", hint: "avancement, jalons, budgets", icon: BarChart3 },
  { key: "expenses", label: "Notes de frais", hint: "dépenses engagées", icon: Receipt },
  { key: "tasks", label: "Tâches", hint: "ouvertes, en retard, terminées", icon: ClipboardList },
  { key: "objectives", label: "Objectifs", hint: "cibles et réalisé", icon: Target },
  { key: "inventory", label: "Inventaire", hint: "matériel et état", icon: Package },
  { key: "agenda", label: "Agenda", hint: "événements de la période", icon: CalendarDays },
];

const iso = (date: Date) => format(date, "yyyy-MM-dd");

function GlobalReportPage() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const start = useServerFn(startAgentRun);
  const advance = useServerFn(advanceAgentRun);
  const getRun = useServerFn(getAgentRun);
  const list = useServerFn(listReports);

  const { data: reports = [] } = useQuery({
    queryKey: ["global-reports"],
    queryFn: () => list(),
  });
  const globals = (reports as any[]).filter((r) => r.doc_type === "global");

  const today = new Date();
  const [from, setFrom] = useState(iso(startOfMonth(today)));
  const [to, setTo] = useState(iso(today));
  const [selected, setSelected] = useState<Source[]>(["reports"]);
  const [instructions, setInstructions] = useState("");
  const [busy, setBusy] = useState(false);
  const [step, setStep] = useState("");

  function toggle(key: Source) {
    setSelected((prev) =>
      prev.includes(key) ? prev.filter((item) => item !== key) : [...prev, key],
    );
  }

  const run = useMutation({
    mutationFn: async () => {
      if (selected.length === 0) throw new Error("Choisissez au moins un module.");
      if (from > to) throw new Error("La date de début doit précéder la date de fin.");

      const label = `${format(new Date(from), "d MMM yyyy", { locale: fr })} → ${format(new Date(to), "d MMM yyyy", { locale: fr })}`;
      setBusy(true);
      setStep("Planification");

      const { id } = await start({
        data: {
          report_type: "global",
          title: `Rapport global — ${label}`,
          instructions:
            instructions.trim() ||
            "Rapport global consolidant les modules sélectionnés sur la période.",
          period_start: from,
          period_end: to,
          sources: selected,
        },
      });

      for (let i = 0; i < 40; i++) {
        const result = await advance({ data: { id } });
        if (result.done) break;
        const { run: current } = await getRun({ data: { id } });
        if (current?.current_step) setStep(current.current_step);
      }

      const { run: fin } = await getRun({ data: { id } });
      if (!fin?.result_report_id) {
        throw new Error(fin?.error_summary || "La génération n'a pas abouti.");
      }
      return fin.result_report_id as string;
    },
    onSuccess: (reportId) => {
      qc.invalidateQueries({ queryKey: ["reports"] });
      toast.success("Rapport global prêt");
      navigate({ to: "/reports/$id", params: { id: reportId } });
    },
    onError: (error: any) => toast.error(error?.message ?? "Génération impossible"),
    onSettled: () => {
      setBusy(false);
      setStep("");
    },
  });

  return (
    <div className="mx-auto w-full max-w-4xl space-y-4 p-4 sm:space-y-6 sm:p-6 lg:p-8">
      <header className="flex flex-wrap items-center gap-2">
        <h1 className="flex items-center gap-2 text-xl font-semibold tracking-tight sm:text-2xl">
          <Globe2 className="h-5 w-5 text-primary" />
          Rapport global
        </h1>
        <span className="text-xs text-muted-foreground">
          Un seul document, plusieurs modules, une période
        </span>
      </header>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Période</CardTitle>
          <CardDescription>Les dates encadrent les données reprises.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2">
          <label className="space-y-1 text-sm">
            <span className="text-muted-foreground">Du</span>
            <Input type="date" value={from} max={to} onChange={(event) => setFrom(event.target.value)} />
          </label>
          <label className="space-y-1 text-sm">
            <span className="text-muted-foreground">Au</span>
            <Input type="date" value={to} min={from} onChange={(event) => setTo(event.target.value)} />
          </label>

          <div className="flex flex-wrap gap-2 sm:col-span-2">
            {[
              { label: "7 derniers jours", days: 7 },
              { label: "30 derniers jours", days: 30 },
              { label: "Ce mois", days: 0 },
            ].map((preset) => (
              <Button
                key={preset.label}
                size="sm"
                variant="outline"
                onClick={() => {
                  if (preset.days === 0) {
                    setFrom(iso(startOfMonth(today)));
                    setTo(iso(today));
                  } else {
                    setFrom(iso(subDays(today, preset.days - 1)));
                    setTo(iso(today));
                  }
                }}
              >
                {preset.label}
              </Button>
            ))}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Modules à inclure</CardTitle>
          <CardDescription>
            Cochez ce que le document doit couvrir. Aucun module n'est inclus par défaut au-delà des
            rapports.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-2 sm:grid-cols-2">
          {SOURCES.map((source) => {
            const active = selected.includes(source.key);
            const Icon = source.icon;
            return (
              <button
                key={source.key}
                type="button"
                onClick={() => toggle(source.key)}
                className={cn(
                  "flex items-start gap-2 rounded-md border p-2 text-left transition-colors",
                  active ? "border-primary/50 bg-primary/5" : "hover:bg-accent",
                )}
              >
                <span
                  className={cn(
                    "mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border",
                    active ? "border-primary bg-primary text-primary-foreground" : "border-input",
                  )}
                >
                  {active && <CheckCircle2 className="h-3 w-3" />}
                </span>
                <span className="min-w-0">
                  <span className="flex items-center gap-1.5 text-sm font-medium">
                    <Icon className="h-3.5 w-3.5 text-muted-foreground" />
                    {source.label}
                  </span>
                  <span className="block truncate text-[11px] text-muted-foreground">
                    {source.hint}
                  </span>
                </span>
              </button>
            );
          })}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Consignes (facultatif)</CardTitle>
          <CardDescription>
            Précisez l'angle attendu : comparer deux mois, insister sur les retards, etc.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Textarea
            rows={3}
            value={instructions}
            onChange={(event) => setInstructions(event.target.value)}
            placeholder="Ex. Mettre en avant les écarts de budget et les retards de livraison."
          />
        </CardContent>
      </Card>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground">
          {selected.length} module{selected.length > 1 ? "s" : ""} sélectionné
          {selected.length > 1 ? "s" : ""}
          {busy && step ? ` · ${step}` : ""}
        </p>
        <Button onClick={() => run.mutate()} disabled={busy || selected.length === 0}>
          {busy ? (
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          ) : (
            <Globe2 className="mr-2 h-4 w-4" />
          )}
          Générer le rapport global
        </Button>
      </div>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Rapports globaux existants</CardTitle>
          <CardDescription>
            Ces documents restent dans ce module — ils n apparaissent pas dans la liste des
            rapports journaliers.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-2">
          {globals.length === 0 && (
            <p className="py-4 text-center text-sm text-muted-foreground">
              Aucun rapport global pour le moment.
            </p>
          )}
          {globals.map((r: any) => (
            <Link
              key={r.id}
              to="/reports/$id"
              params={{ id: r.id }}
              className="flex flex-wrap items-center justify-between gap-2 rounded-md border p-2 hover:bg-accent"
            >
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium">{r.title}</span>
                <span className="block text-[11px] text-muted-foreground">
                  {r.period_start} → {r.period_end} · {r.author_name}
                </span>
              </span>
              <Badge variant="secondary" className="shrink-0">
                Ouvrir
              </Badge>
            </Link>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
