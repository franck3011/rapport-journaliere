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
