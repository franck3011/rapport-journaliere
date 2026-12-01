import { createMiddleware } from "@tanstack/react-start";

export type AiQuotaClient = {
  rpc: (functionName: "consume_ai_usage_event") => PromiseLike<{
    data: boolean | null;
    error: { message: string } | null;
  }>;
};

/**
 * Quota d'usage IA : 80 appels par utilisateur sur une fenêtre glissante de 24 h.
 * La consommation atomique est faite en base afin que les requêtes concurrentes
 * et les routes HTTP directes partagent le même plafond.
 */
export class AiQuotaExceededError extends Error {
  constructor() {
    super(
      "Quota quotidien d'analyses IA atteint. Réessayez demain ou contactez votre administrateur.",
    );
    this.name = "AiQuotaExceededError";
  }
}

export class AiQuotaUnavailableError extends Error {
  constructor() {
    super("Service IA temporairement indisponible. Réessayez dans un instant.");
    this.name = "AiQuotaUnavailableError";
  }
}

export async function assertAiQuota(supabase: AiQuotaClient): Promise<void> {
  const { data, error } = await supabase.rpc("consume_ai_usage_event");

  if (error) {
    // La fonction SQL n'existe pas encore (migration non appliquée) : on ne
    // bloque pas l'IA pour autant. Le quota redeviendra effectif dès que
    // consume_ai_usage_event sera créée en base.
    const missing = /could not find the function|does not exist|42883|schema cache/i.test(
      error.message,
    );
    if (missing) {
      console.warn(
        "[ai-quota] quota non appliqué en base — exécutez la migration 20261201120000_security_hardening.sql",
      );
      return;
    }
    console.error("[ai-quota] consommation indisponible :", error.message);
    throw new AiQuotaUnavailableError();
  }

  if (data !== true) throw new AiQuotaExceededError();
}

/**
 * Middleware à chaîner après requireSupabaseAuth :
 *   .middleware([requireSupabaseAuth, requireAiQuota])
 */
export const requireAiQuota = createMiddleware({ type: "function" }).server(
  async ({ next, context }) => {
    const { supabase, userId } = context as unknown as {
      supabase: AiQuotaClient;
      userId: string;
    };
    if (userId) await assertAiQuota(supabase);
    return next();
  },
);
