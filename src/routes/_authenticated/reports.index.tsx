import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { listReports, deleteReport, getReport } from "@/lib/reports.functions";
import { useServerFn } from "@tanstack/react-start";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Input } from "@/components/ui/input";
import { formatLongDate } from "@/lib/date-utils";
import { downloadReportPdf, shareReportPdf, downloadReportsBundle } from "@/lib/pdf-utils";
import {
  Plus,
  FileText,
  Download,
  Share2,
  MoreHorizontal,
  Pencil,
  Trash2,
  Eye,
  Search,
  ChevronDown,
  ShieldCheck,
  Layers,
  ChevronUp,
  Loader2,
  FileDown,
  Globe2,

  
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { getRoleAudit } from "@/lib/role-audit.functions";
import { levelLabel } from "@/lib/reports.types";
import { cn } from "@/lib/utils";
import { MonthlyReportButton } from "@/components/MonthlyReportButton";
import { downloadCsv, fileStamp } from "@/lib/export-csv";
import { CombineRangeButton } from "@/components/CombineRangeButton";
import { parseISO, format } from "date-fns";
import { fr } from "date-fns/locale";

export const Route = createFileRoute("/_authenticated/reports/")({
  head: () => ({
    meta: [
      { title: "Rapports journaliers — DailyBrief" },
      {
        name: "description",
        content: "Tous les rapports d'activités de votre équipe, triés par date.",
      },
    ],
  }),
  component: ReportsListPage,
});

function ReportsListPage() {
  const { user } = Route.useRouteContext();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const list = useServerFn(listReports);
  const fetchOne = useServerFn(getReport);
  const del = useServerFn(deleteReport);

  const query = useQuery({
    queryKey: ["reports"],
    queryFn: () => list(),
  });

  const [toDelete, setToDelete] = useState<string | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [bulkLoading, setBulkLoading] = useState(false);
  const [search, setSearch] = useState("");
  const [scope, setScope] = useState<"all" | "mine">("all");
  const [monthFrom, setMonthFrom] = useState<string>("all");
  const [monthTo, setMonthTo] = useState<string>("all");

  const auditFn = useServerFn(getRoleAudit);
  const roleQuery = useQuery({
    queryKey: ["role-audit"],
    queryFn: () => auditFn(),
    staleTime: 60_000,
  });
  const role = roleQuery.data ?? null;
  const roleActions = role
    ? [
        "Voir",
        ...(role.permissions.validate ? ["Valider"] : []),
        role.permissions.delete_own ? "Supprimer (les miens)" : "",
      ].filter(Boolean)
    : [];

  const monthOptions = useMemo(() => {
    const keys = new Set<string>();
    (query.data ?? []).forEach((r) => keys.add(r.report_date.slice(0, 7)));
    return Array.from(keys)
      .sort((a, b) => (a < b ? 1 : -1))
      .map((key) => {
        const label = format(parseISO(`${key}-01`), "LLLL yyyy", { locale: fr });
        return { key, label: label.charAt(0).toUpperCase() + label.slice(1) };
      });
  }, [query.data]);

  const filtered = useMemo(() => {
    const rows = query.data ?? [];
    const q = search.trim().toLowerCase();
    const lo = monthFrom !== "all" && monthTo !== "all" && monthTo < monthFrom ? monthTo : monthFrom;
    const hi = monthFrom !== "all" && monthTo !== "all" && monthTo < monthFrom ? monthFrom : monthTo;
    return rows.filter((r) => {
      // Les plannings vivent dans leur propre module : on ne les melange pas aux rapports.
      if (r.doc_type === "plan") return false;
      const m = r.report_date.slice(0, 7);
      if (lo !== "all" && m < lo) return false;
      if (hi !== "all" && m > hi) return false;
      if (scope === "mine" && r.author_id !== user.id) return false;
      if (!q) return true;
      return [r.title, r.intro, r.author_name]
        .filter(Boolean)
        .some((s) => s.toLowerCase().includes(q));
    });
  }, [query.data, search, scope, user.id, monthFrom, monthTo]);

  // Les rapports générés portent une période. Les rapports globaux ont leur
  // propre section : ils ne doivent pas se mêler aux combinés de rapports.
  const summaries = useMemo(
    () => filtered.filter((r) => r.period_start && r.period_end && r.doc_type !== "global"),
    [filtered],
  );

  const globalReports = useMemo(
    () => filtered.filter((r) => r.doc_type === "global"),
    [filtered],
  );
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  const grouped = useMemo(() => {
    const map = new Map<string, { label: string; items: typeof filtered }>();
    for (const r of filtered) {
      const d = parseISO(r.report_date);
      const key = format(d, "yyyy-MM");
      const label = format(d, "LLLL yyyy", { locale: fr });
      const cap = label.charAt(0).toUpperCase() + label.slice(1);
      if (!map.has(key)) map.set(key, { label: cap, items: [] });
      map.get(key)!.items.push(r);
    }
    return Array.from(map.entries())
      .sort(([a], [b]) => (a < b ? 1 : -1))
      .map(([key, v]) => ({ key, ...v }));
  }, [filtered]);

  const currentMonthKey = format(new Date(), "yyyy-MM");
  const COMBINE_OPEN_KEY = "reports:combineOpen";
  const [combineOpen, setCombineOpen] = useState<boolean>(() => {
    try {
      return localStorage.getItem(COMBINE_OPEN_KEY) === "1";
    } catch {
      return false;
    }
  });
  const OPEN_MONTHS_KEY = "reports:openMonths";
  const [openMonths, setOpenMonths] = useState<Set<string>>(
    () => new Set([currentMonthKey]),
  );
  const [monthsRestored, setMonthsRestored] = useState(false);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(OPEN_MONTHS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) setOpenMonths(new Set(parsed.filter((k) => typeof k === "string")));
      }
    } catch {
      // préférence illisible : on garde le mois en cours ouvert
    }
    setMonthsRestored(true);
  }, []);

  useEffect(() => {
    if (!monthsRestored) return;
    try {
      localStorage.setItem(OPEN_MONTHS_KEY, JSON.stringify(Array.from(openMonths)));
    } catch {
      // stockage indisponible : la préférence n'est pas persistée
    }
  }, [openMonths, monthsRestored]);
  const isSearching = search.trim().length > 0;
  // Chargement progressif : un mois à la fois, pour éviter un défilement sans fin.
  const [visibleMonths, setVisibleMonths] = useState(1);
  // Affiché quand la page est défilée : permet de remonter d'un geste.
  const [showScrollTop, setShowScrollTop] = useState(false);
  useEffect(() => {
    const onScroll = () => setShowScrollTop(window.scrollY > 600);
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  function toggleMonth(key: string) {
    setOpenMonths((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }




  const deleteMut = useMutation({
    mutationFn: (id: string) => del({ data: { id } }),
    onSuccess: () => {
      toast.success("Rapport supprimé");
      queryClient.invalidateQueries({ queryKey: ["reports"] });
      setToDelete(null);
    },
    onError: (e: any) => toast.error(e?.message ?? "Suppression impossible"),
  });

  async function handleDownloadOne(id: string) {
    try {
      const r = await fetchOne({ data: { id } });
      await downloadReportPdf(r);
    } catch (e: any) {
      toast.error(e?.message ?? "Téléchargement impossible");
    }
  }

  async function handleShareOne(id: string) {
    try {
      const r = await fetchOne({ data: { id } });
      await shareReportPdf(r);
    } catch (e: any) {
      toast.error(e?.message ?? "Partage impossible");
    }
  }

  async function handleBulkDownload() {
    if (selected.size === 0) return;
    setBulkLoading(true);
    try {
      const reports = await Promise.all(
        Array.from(selected).map((id) => fetchOne({ data: { id } })),
      );
      await downloadReportsBundle(reports);
      toast.success(`${reports.length} rapport(s) téléchargé(s)`);
      setSelected(new Set());
    } catch (e: any) {
      toast.error(e?.message ?? "Téléchargement impossible");
    } finally {
      setBulkLoading(false);
    }
  }

  function toggle(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  return (
    <div className="mx-auto w-full max-w-6xl space-y-4 p-4 sm:space-y-6 sm:p-6 lg:p-8">
      <div className="grid grid-cols-1 gap-4 mb-8 sm:flex sm:flex-wrap sm:items-start sm:justify-between">
        <div className="flex flex-wrap items-center justify-between gap-3 sm:block">
          <h1 className="min-w-0 truncate text-xl font-semibold tracking-tight sm:text-3xl">
            Rapports journaliers
          </h1>
          <div className="flex shrink-0 items-center gap-2">
            <Button asChild size="sm" data-tour="reports-new" className="shrink-0">
            <Link to="/reports/new" search={{}} aria-label="Nouveau rapport">
              <Plus className="h-4 w-4" />
            </Link>
          </Button>
              <Button
                variant="outline"
                size="sm"
                className="shrink-0"
                disabled={filtered.length === 0}
                title="Exporter en CSV"
                aria-label="Exporter en CSV"
                onClick={() =>
                  downloadCsv(
                    `rapports-${fileStamp()}.csv`,
                    ["Date", "Titre", "Auteur", "Statut", "Type", "Numéro"],
                    filtered.map((r: any) => [
                      r.report_date,
                      r.title,
                      r.author_name,
                      r.status ?? "",
                      r.doc_type ?? "report",
                      r.doc_number ?? "",
                    ]),
                  )
                }
              >
                <FileDown className="h-4 w-4" />
              </Button>
        </div>
          </div>
        <div className="min-w-0">
          <p className="mt-1 hidden text-sm text-muted-foreground sm:block">
            Consultez tous les rapports de l'équipe, triés par date.
          </p>
          {role && (
            <div className="mt-2 hidden flex-wrap items-center gap-2 sm:flex">
              <Badge variant="default" className="gap-1">
                <ShieldCheck className="h-3 w-3" />
                {levelLabel(role.my_level)}
                {role.is_owner ? " · Propriétaire" : ""}
              </Badge>
              {roleActions.map((a) => (
                <Badge key={a} variant="outline">
                  {a}
                </Badge>
              ))}
            </div>
          )}
        </div>
        <div className="mt-2 flex items-center gap-2 overflow-x-auto pb-1 sm:mt-0 sm:flex-wrap sm:overflow-visible sm:pb-0">
          {selected.size > 0 && (
            <Button
              variant="outline"
              onClick={handleBulkDownload}
              disabled={bulkLoading}
            >
              <Download className="h-4 w-4 mr-2" />
              Télécharger ({selected.size})
            </Button>
          )}
          <span data-tour="reports-tools" className="inline-flex items-center gap-2"><MonthlyReportButton monthKey={currentMonthKey} variant="outline" />
          <CombineRangeButton /></span>
        </div>
      </div>

      <div className="mb-6 flex flex-wrap items-center gap-3">
        <div className="inline-flex rounded-md border border-border bg-background p-0.5">
          <button
            type="button"
            onClick={() => setScope("all")}
            className={cn(
              "px-3 py-1.5 text-sm rounded-sm transition-colors",
              scope === "all"
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            Tous
          </button>
          <button
            type="button"
            onClick={() => setScope("mine")}
            className={cn(
              "px-3 py-1.5 text-sm rounded-sm transition-colors",
              scope === "mine"
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            Mes rapports
          </button>
        </div>
        {monthOptions.length > 0 && (
          <div className="flex w-full items-center gap-2 sm:w-auto">
            <Select value={monthFrom} onValueChange={setMonthFrom}>
              <SelectTrigger className="w-full sm:w-[150px]">
                <SelectValue placeholder="Depuis" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Depuis le début</SelectItem>
                {monthOptions.map((m) => (
                  <SelectItem key={m.key} value={m.key}>
                    {m.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <span className="hidden text-sm text-muted-foreground sm:inline">→</span>
            <Select value={monthTo} onValueChange={setMonthTo}>
              <SelectTrigger className="w-full sm:w-[150px]">
                <SelectValue placeholder="Jusqu'à" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Jusqu'à aujourd'hui</SelectItem>
                {monthOptions.map((m) => (
                  <SelectItem key={m.key} value={m.key}>
                    {m.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {(monthFrom !== "all" || monthTo !== "all") && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setMonthFrom("all");
                  setMonthTo("all");
                }}
              >
                Réinitialiser
              </Button>
            )}
          </div>
        )}
      </div>

      {query.isLoading && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-40 rounded-lg" />
          ))}
        </div>
      )}

      {query.isError && (
        <Card>
          <CardContent className="py-8 text-center text-destructive">
            Impossible de charger les rapports.
          </CardContent>
        </Card>
      )}

      {query.data && query.data.length === 0 && (
        <Card className="border-dashed">
          <CardContent className="py-16 text-center">
            <FileText className="h-10 w-10 mx-auto text-muted-foreground mb-3" />
            <h3 className="font-medium mb-1">Aucun rapport pour le moment</h3>
            <p className="text-sm text-muted-foreground mb-4">
              Créez votre premier rapport d'activité.
            </p>
          </CardContent>
        </Card>
      )}

      {query.data && query.data.length > 0 && filtered.length === 0 && (
        <Card className="border-dashed">
          <CardContent className="py-12 text-center text-muted-foreground">
            Aucun rapport ne correspond aux filtres sélectionnés.
          </CardContent>
        </Card>
      )}

      {!isSearching && visibleMonths > 1 && (
        <div className="mb-2 flex items-center justify-end">
          <Button size="sm" variant="ghost" onClick={() => setVisibleMonths(1)}>
            <ChevronUp className="mr-1.5 h-4 w-4" />
            Réduire à un mois
          </Button>
        </div>
      )}

      {globalReports.length > 0 && (
        <section className="mb-8">
          <div className="mb-3 flex flex-wrap items-center gap-2 border-b border-border pb-2 text-sm font-semibold uppercase tracking-wide text-muted-foreground">
            <Globe2 className="h-4 w-4 text-primary" />
            Rapports globaux
            <span className="text-xs font-normal normal-case tracking-normal">
              ({globalReports.length})
            </span>
          </div>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {globalReports.map((r) => (
              <Card key={r.id} className="flex flex-col border-indigo-300/50">
                <CardContent className="flex flex-1 flex-col gap-2 p-4">
                  <Badge variant="secondary" className="w-fit">
                    Du {formatLongDate(r.period_start ?? r.report_date)} au {formatLongDate(r.period_end ?? r.report_date)}
                  </Badge>
                  <Link
                    to="/reports/$id"
                    params={{ id: r.id }}
                    className="line-clamp-2 text-sm font-medium hover:underline"
                  >
                    {r.title}
                  </Link>
                  <span className="mt-auto text-xs text-muted-foreground">
                    {r.author_name}
                  </span>
                </CardContent>
              </Card>
            ))}
          </div>
        </section>
      )}

            {summaries.length > 0 && (
        <section className="mb-10">
                <button
                  type="button"
                  onClick={() => {
                    const next = !combineOpen;
                    setCombineOpen(next);
                    try { localStorage.setItem(COMBINE_OPEN_KEY, next ? "1" : "0"); } catch {}
                  }}
                  className="mb-3 pb-2 border-b border-border flex w-full items-center gap-2 text-sm font-semibold uppercase tracking-wide text-muted-foreground hover:text-foreground transition-colors"
                >
                  <Layers className="h-4 w-4 text-primary" />
                  Rapports combinés
                  <span className="text-xs font-normal normal-case tracking-normal">
                    ({summaries.length})
                  </span>
                  <ChevronDown
                    className={`ml-auto h-4 w-4 transition-transform ${combineOpen ? "" : "-rotate-90"}`}
                  />
                </button>
              {combineOpen && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {summaries.map((r) => (
              <Card key={r.id} className="flex flex-col border-primary/30">
                <CardContent className="p-5 flex flex-col flex-1 gap-2">
                  <Badge variant="secondary" className="w-fit">
                    Du {formatLongDate(r.period_start!)} au {formatLongDate(r.period_end!)}
                  </Badge>
                  <Link
                    to="/reports/$id"
                    params={{ id: r.id }}
                    className="font-semibold leading-snug hover:text-primary transition-colors line-clamp-2"
                  >
                    {r.title}
                  </Link>
                  <div className="mt-auto flex flex-wrap gap-2 pt-2">
                    <Button asChild size="sm" variant="outline">
                      <Link to="/reports/$id" params={{ id: r.id }}>
                        <Eye className="h-4 w-4 mr-1.5" />
                        Voir
                      </Link>
                    </Button>
                    <Button
                      size="sm"
                      disabled={downloadingId === r.id}
                      onClick={async () => {
                        setDownloadingId(r.id);
                        try {
                          await handleDownloadOne(r.id);
                        } finally {
                          setDownloadingId(null);
                        }
                      }}
                    >
                      {downloadingId === r.id ? (
                        <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />
                      ) : (
                        <Download className="h-4 w-4 mr-1.5" />
                      )}
                      {downloadingId === r.id ? "Préparation…" : "Télécharger PDF"}
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
              )}
        </section>
      )}

      <div className="mb-3">
        <div className="relative flex-1 min-w-[220px] max-w-lg">
          <Search className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
          <Input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            data-tour="reports-search"
            placeholder="Rechercher par titre, intro ou auteur…"
            className="pl-9"
          />
        </div>
      </div>

          {grouped.slice(0, isSearching ? grouped.length : visibleMonths).map((group) => {
        const isOpen = true; // mois toujours déplié : les cartes sont visibles d'emblée
        return (
        <section key={group.key} className="mb-10">
            <div className="mb-3 flex items-center gap-2 border-b border-border/60 pb-1.5">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                {group.label}
              </span>
              <span className="text-[11px] tabular-nums text-muted-foreground/60">
                {group.items.length}
              </span>
              <div className="ml-auto">
                <MonthlyReportButton monthKey={group.key} size="sm" variant="ghost" />
              </div>
            </div>
          {isOpen && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">


            {group.items.map((r) => {
              const isMine = r.author_id === user.id;
              const isSel = selected.has(r.id);
              return (
                <Card
                  key={r.id}
                  className={cn(
                    "group transition-shadow hover:shadow-md relative flex flex-col",
                    isSel && "ring-2 ring-primary",
                  )}
                >
                  <CardContent className="p-5 flex flex-col flex-1">
                    <div className="flex flex-wrap items-start justify-between gap-2 mb-2">
                      <div className="flex items-center gap-2">
                        <Checkbox
                          checked={isSel}
                          onCheckedChange={() => toggle(r.id)}
                          aria-label="Sélectionner"
                        />
                        <span className="text-xs font-medium text-primary">
                  {r.created_at ? `${new Date(r.created_at).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })} · ` : ""}{formatLongDate(r.report_date)}
                        </span>
                      </div>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="icon" className="h-7 w-7" aria-label="Actions sur le rapport">
                            <MoreHorizontal className="h-4 w-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem
                            onClick={() =>
                              navigate({
                                to: "/reports/$id",
                                params: { id: r.id },
                              })
                            }
                          >
                            <Eye className="h-4 w-4 mr-2" />
                            Voir
                          </DropdownMenuItem>
                          <DropdownMenuItem onClick={() => handleDownloadOne(r.id)}>
                            <Download className="h-4 w-4 mr-2" />
                            Télécharger PDF
                          </DropdownMenuItem>
                          <DropdownMenuItem onClick={() => handleShareOne(r.id)}>
                            <Share2 className="h-4 w-4 mr-2" />
                            Partager
                          </DropdownMenuItem>
                          {isMine && (
                            <>
                              <DropdownMenuSeparator />
                              <DropdownMenuItem
                                onClick={() =>
                                  navigate({
                                    to: "/reports/$id/edit",
                                    params: { id: r.id },
                                  })
                                }
                              >
                                <Pencil className="h-4 w-4 mr-2" />
                                Modifier
                              </DropdownMenuItem>
                              <DropdownMenuItem
                                className="text-destructive focus:text-destructive"
                                onClick={() => setToDelete(r.id)}
                              >
                                <Trash2 className="h-4 w-4 mr-2" />
                                Supprimer
                              </DropdownMenuItem>
                            </>
                          )}
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>
                    <Link
                      to="/reports/$id"
                      params={{ id: r.id }}
                      className="text-lg font-semibold leading-snug hover:text-primary transition-colors line-clamp-2"
                    >
                      {r.title}
                    </Link>
                    {r.intro && (
                      <p className="text-sm text-muted-foreground line-clamp-2 mt-2 flex-1">
                        {r.intro}
                      </p>
                    )}
                    <div className="mt-4 pt-3 border-t border-border text-xs text-muted-foreground">
                      <div>
                        Par <span className="font-medium text-foreground">{r.author_name}</span>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
            </div>
          )}
        </section>
        );

      })}
          {!isSearching && visibleMonths < grouped.length && (
            <div className="mt-2 mb-8 flex justify-center">
              <Button
                variant="outline"
                onClick={() => setVisibleMonths((v) => v + 2)}
              >
                Afficher les mois précédents ({grouped.length - visibleMonths})
              </Button>
            </div>
          )}



      {showScrollTop && (
        <button
          type="button"
          onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
          aria-label="Remonter en haut"
          className="fixed bottom-[calc(6rem+env(safe-area-inset-bottom))] right-4 z-40 flex h-10 w-10 items-center justify-center rounded-full border border-border bg-background shadow-lg transition-transform hover:scale-105 md:bottom-6"
        >
          <ChevronUp className="h-5 w-5" />
        </button>
      )}
      <AlertDialog open={!!toDelete} onOpenChange={(o) => !o && setToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Supprimer ce rapport ?</AlertDialogTitle>
            <AlertDialogDescription>
              Cette action est irréversible. Le rapport et toutes ses images seront supprimés.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Annuler</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => toDelete && deleteMut.mutate(toDelete)}
            >
              Supprimer
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
