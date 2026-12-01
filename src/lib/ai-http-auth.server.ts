import { createClient } from "@supabase/supabase-js";
import { AiQuotaExceededError, assertAiQuota, type AiQuotaClient } from "@/lib/ai-quota";

type AiAuthResult = { ok: true; supabase: AiQuotaClient } | { ok: false; response: Response };

function jsonError(status: number, error: string): Response {
  return new Response(JSON.stringify({ error }), {
    status,
    headers: {
      "content-type": "application/json",
      "cache-control": "no-store",
    },
  });
}

/** Vérifie le JWT et construit un client Supabase réellement lié à son porteur. */
export async function authenticateAiRequest(request: Request): Promise<AiAuthResult> {
  const authHeader = request.headers.get("authorization");
  if (!authHeader?.startsWith("Bearer ")) {
    return { ok: false, response: jsonError(401, "Authentification requise") };
  }

  const token = authHeader.slice("Bearer ".length).trim();
  if (!token || token.split(".").length !== 3) {
    return { ok: false, response: jsonError(401, "Jeton invalide") };
  }

  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) {
    return { ok: false, response: jsonError(500, "Configuration backend manquante") };
  }

  const supabase = createClient(url, key, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: {
      storage: undefined,
      persistSession: false,
      autoRefreshToken: false,
    },
  });

  const { data, error } = await supabase.auth.getClaims(token);
  const userId = data?.claims?.sub;
  if (error || typeof userId !== "string" || !userId) {
    return { ok: false, response: jsonError(401, "Session invalide ou expirée") };
  }

  return { ok: true, supabase: supabase as unknown as AiQuotaClient };
}

/** À appeler après validation du contenu, juste avant tout appel facturé à l'IA. */
export async function consumeAiQuota(supabase: AiQuotaClient): Promise<Response | null> {
  try {
    await assertAiQuota(supabase);
    return null;
  } catch (error) {
    if (error instanceof AiQuotaExceededError) {
      return jsonError(429, "Limite de requêtes IA atteinte. Réessayez demain.");
    }
    return jsonError(503, "Service IA temporairement indisponible");
  }
}
