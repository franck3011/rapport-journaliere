import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

const input = z.object({
  from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  sources: z.array(z.string()).default([]),
});

export type SourcePreview = {
  source: string;
  count: number;
  error?: string;
};

/**
 * Aperçu du volume de données disponibles avant de générer un rapport global.
 *
 * Compte uniquement les lignes accessibles à l'utilisateur (RLS) et comprises
 * dans la période. Permet d'éviter une génération sur un module vide.
 */
export const previewSources = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => input.parse(data))
  .handler(async ({ data, context }): Promise<SourcePreview[]> => {
    const sb: any = context.supabase;
    const { from, to, sources } = data;
    const results: SourcePreview[] = [];

    const count = async (
      source: string,
      table: string,
      dateColumn?: string,
      apply?: (query: any) => any,
    ) => {
      if (!sources.includes(source)) return;
      try {
        let query = sb.from(table).select("id", { count: "exact", head: true });
        if (dateColumn) query = query.gte(dateColumn, from).lte(dateColumn, to);
        if (apply) query = apply(query);
        const { count: total, error } = await query;
        results.push({ source, count: total ?? 0, error: error?.message });
      } catch (error: any) {
        results.push({ source, count: 0, error: error?.message ?? "indisponible" });
      }
    };

    await Promise.all([
      count("reports", "reports", "report_date", (q) => q.is("period_start", null)),
      count("projects", "projects"),
      count("expenses", "expense_reports", "expense_date"),
      count("tasks", "tasks", "due_date"),
      count("objectives", "objectives"),
      count("inventory", "company_inventory_items"),
      count("agenda", "company_agenda_events", "event_date"),
    ]);

    return results;
  });
