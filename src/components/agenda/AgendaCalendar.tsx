import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ChevronLeft, ChevronRight, PartyPopper } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getPublicHolidays, type PublicHoliday } from "@/lib/agenda/holidays.functions";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

const WEEKDAYS = ["L", "M", "M", "J", "V", "S", "D"];
const MONTHS = [
  "Janvier", "Février", "Mars", "Avril", "Mai", "Juin",
  "Juillet", "Août", "Septembre", "Octobre", "Novembre", "Décembre",
];

const iso = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;

function formatLongDate(iso: string): string {
  const [year, month, day] = iso.split("-").map(Number);
  return `${day} ${MONTHS[(month ?? 1) - 1].toLowerCase()} ${year}`;
}

export type CalendarEvent = {
  id: string;
  title: string;
  event_date: string;
  kind?: string | null;
};

/**
 * Calendrier mensuel de l'agenda.
 *
 * Les jours fériés sont récupérés sur Internet (API publique) et mis en cache
 * côté serveur : ils apparaissent automatiquement, sans saisie.
 */
export function AgendaCalendar({ events }: { events: CalendarEvent[] }) {
  const today = new Date();
  const [cursor, setCursor] = useState({ year: today.getFullYear(), month: today.getMonth() });
  const [selected, setSelected] = useState<string | null>(null);

  const holidaysFn = useServerFn(getPublicHolidays);
  const { data: holidays = [], isLoading } = useQuery({
    queryKey: ["public-holidays", cursor.year],
    queryFn: () => holidaysFn({ data: { year: cursor.year } }),
    staleTime: 12 * 60 * 60 * 1000,
  });

  const holidayByDate = useMemo(() => {
    const map = new Map<string, PublicHoliday>();
    for (const h of holidays) map.set(h.date, h);
    return map;
  }, [holidays]);

  const eventsByDate = useMemo(() => {
    const map = new Map<string, CalendarEvent[]>();
    for (const event of events) {
      const key = event.event_date?.slice(0, 10);
      if (!key) continue;
      const list = map.get(key) ?? [];
      list.push(event);
      map.set(key, list);
    }
    return map;
  }, [events]);

  const days = useMemo(() => {
    const first = new Date(cursor.year, cursor.month, 1);
    const offset = (first.getDay() + 6) % 7; // lundi = 0
    const count = new Date(cursor.year, cursor.month + 1, 0).getDate();
    const cells: Array<{ date: Date | null; key: string }> = [];
    for (let i = 0; i < offset; i++) cells.push({ date: null, key: `empty-${i}` });
    for (let d = 1; d <= count; d++) {
      const date = new Date(cursor.year, cursor.month, d);
      cells.push({ date, key: iso(date) });
    }
    return cells;
  }, [cursor]);

  function shift(delta: number) {
    setCursor((prev) => {
      const next = new Date(prev.year, prev.month + delta, 1);
      return { year: next.getFullYear(), month: next.getMonth() };
    });
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1">
          <Button size="icon" variant="outline" className="h-8 w-8" onClick={() => shift(-1)} aria-label="Mois précédent">
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <span className="min-w-[130px] text-center text-sm font-medium">
            {MONTHS[cursor.month]} {cursor.year}
          </span>
          <Button size="icon" variant="outline" className="h-8 w-8" onClick={() => shift(1)} aria-label="Mois suivant">
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
        <Button
          size="sm"
          variant="ghost"
          onClick={() => setCursor({ year: today.getFullYear(), month: today.getMonth() })}
        >
          Aujourd'hui
        </Button>
      </div>

      <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-medium text-muted-foreground">
        {WEEKDAYS.map((day, index) => (
          <div key={index}>{day}</div>
        ))}
      </div>

      <div className="grid grid-cols-7 gap-1">
        {days.map((cell) => {
          if (!cell.date) return <div key={cell.key} />;
          const key = cell.key;
          const holiday = holidayByDate.get(key);
          const dayEvents = eventsByDate.get(key) ?? [];
          const isToday = key === iso(today);

          return (
            <button
              key={key}
              type="button"
              onClick={() => setSelected(key)}
              className={[
                "min-h-[46px] rounded-md border p-1 text-left text-[11px]",
                holiday ? "border-amber-300/60 bg-amber-50 dark:border-amber-500/40 dark:bg-amber-500/10" : "",
                isToday ? "ring-2 ring-primary/50" : "",
                "w-full transition-colors hover:border-primary/50",
              ].join(" ")}
              title={holiday ? `Férié : ${holiday.localName || holiday.name}` : undefined}
            >
              <div className="flex items-center justify-between">
                <span className={isToday ? "font-bold text-primary" : "text-muted-foreground"}>
                  {cell.date.getDate()}
                </span>
                {holiday && <PartyPopper className="h-3 w-3 text-amber-600" />}
              </div>

              {dayEvents.length > 0 && (
                <div className="mt-0.5 flex flex-wrap gap-0.5">
                  {dayEvents.slice(0, 3).map((event) => (
                    <span
                      key={event.id}
                      className="h-1.5 w-1.5 rounded-full bg-primary"
                      title={event.title}
                    />
                  ))}
                  {dayEvents.length > 3 && (
                    <span className="text-[9px] text-muted-foreground">+{dayEvents.length - 3}</span>
                  )}
                </div>
              )}
            </button>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-muted-foreground">
        <span className="inline-flex items-center gap-1">
          <span className="h-1.5 w-1.5 rounded-full bg-primary" /> événement
        </span>
        <span className="inline-flex items-center gap-1">
          <PartyPopper className="h-3 w-3 text-amber-600" /> jour férié
        </span>
        {isLoading && <span>Chargement des jours fériés…</span>}
      {selected && (
        <Dialog open onOpenChange={(open) => { if (!open) setSelected(null); }}>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle>
                {formatLongDate(selected)}
              </DialogTitle>
            </DialogHeader>

            <div className="space-y-3 text-sm">
              {holidayByDate.get(selected) ? (
                <div className="rounded-md border border-amber-300/60 bg-amber-50 p-3 dark:border-amber-500/40 dark:bg-amber-500/10">
                  <div className="flex items-center gap-2 font-medium">
                    <PartyPopper className="h-4 w-4 text-amber-600" />
                    {holidayByDate.get(selected)!.localName || holidayByDate.get(selected)!.name}
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                    {holidayByDate.get(selected)!.description}
                  </p>
                  {holidayByDate.get(selected)!.name &&
                    holidayByDate.get(selected)!.name !== holidayByDate.get(selected)!.localName && (
                      <p className="mt-1 text-[11px] italic text-muted-foreground">
                        {holidayByDate.get(selected)!.name}
                      </p>
                    )}
                </div>
              ) : (
                <p className="text-xs text-muted-foreground">Aucun jour férié ce jour-là.</p>
              )}

              <div>
                <p className="mb-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  Événements
                </p>
                {(eventsByDate.get(selected) ?? []).length === 0 ? (
                  <p className="text-xs text-muted-foreground">Aucun événement prévu.</p>
                ) : (
                  <ul className="space-y-1">
                    {(eventsByDate.get(selected) ?? []).map((event) => (
                      <li key={event.id} className="flex items-start gap-2 rounded border p-2">
                        <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-primary" />
                        <span className="min-w-0">
                          <span className="block truncate">{event.title}</span>
                          {event.kind && (
                            <span className="text-[11px] text-muted-foreground">{event.kind}</span>
                          )}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </DialogContent>
        </Dialog>
      )}
      </div>
    </div>
  );
}
