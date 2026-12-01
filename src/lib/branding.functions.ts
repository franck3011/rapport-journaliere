import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

/**
 * Identité visuelle : le logo appartient à l'entreprise et n'est modifiable
 * que par son propriétaire. L'avatar personnel reste, lui, dans le profil.
 */

export type CompanyBranding = {
  companyId: string | null;
  companyName: string | null;
  logoUrl: string | null;
  isOwner: boolean;
};


/**
 * Résout l'entreprise de l'utilisateur de façon DÉTERMINISTE.
 *
 * `maybeSingle()` échoue silencieusement quand un utilisateur appartient à
 * plusieurs entreprises : on préfère donc explicitement celle qu'il possède,
 * sinon la plus ancienne adhésion. Sans cet ordre, deux comptes pouvaient
 * afficher l'identité d'une autre entreprise.
 */
async function resolveCompany(supabase: any, userId: string): Promise<any | null> {
  const { data: owned } = await supabase
    .from("companies")
    .select("id, name, logo_url, owner_id")
    .eq("owner_id", userId)
    .order("created_at", { ascending: true })
    .limit(1);
  if (owned && owned[0]) return owned[0];

  const { data: memberships } = await supabase
    .from("company_members")
    .select("company_id, created_at")
    .eq("user_id", userId)
    .order("created_at", { ascending: true })
    .limit(1);
  const companyId = memberships?.[0]?.company_id;
  if (!companyId) return null;

  const { data: company } = await supabase
    .from("companies")
    .select("id, name, logo_url, owner_id")
    .eq("id", companyId)
    .maybeSingle();
  return company ?? null;
}
const EMPTY: CompanyBranding = {
  companyId: null,
  companyName: null,
  logoUrl: null,
  isOwner: false,
};

export const getMyCompanyBranding = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<CompanyBranding> => {
    const supabase: any = context.supabase;
    const userId: string = context.userId;

    // Résolution déterministe : propriétaire d'abord, sinon adhésion la plus ancienne.
    const company = await resolveCompany(supabase, userId);
    if (!company) return EMPTY;
    return {
      companyId: company.id,
      companyName: company.name ?? null,
      logoUrl: company.logo_url ?? null,
      isOwner: company.owner_id === userId,
    };
  });

export const setCompanyLogo = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) =>
    z
      .object({
        logoUrl: z.string().url().max(2000).nullable(),
      })
      .parse(data),
  )
  .handler(async ({ data, context }) => {
    const supabase: any = context.supabase;
    const userId: string = context.userId;

    const company = await resolveCompany(supabase, userId);
    if (!company) throw new Error("Vous devez appartenir à une entreprise.");
    if (company.owner_id !== userId) {
      throw new Error("Seul le propriétaire de l'entreprise peut changer le logo.");
    }

    const { error } = await supabase
      .from("companies")
      .update({ logo_url: data.logoUrl })
      .eq("id", company.id);
    if (error) throw new Error(error.message);

    return { ok: true };
  });
