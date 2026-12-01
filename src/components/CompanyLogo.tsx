import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { getMyCompanyBranding } from "@/lib/branding.functions";

/**
 * Logo affiché dans l'application et dans les documents.
 *
 * Aucun logo d'entreprise n'était utilisé comme repli : c'était le logo du
 * fondateur (`/logo-mbc.png`) qui apparaissait chez tous les clients. Le repli
 * est désormais la marque DailyBrief.
 */
export const DEFAULT_LOGO = "/favicon-dailybrief.png";

export function CompanyLogo({
  className = "h-14 w-auto",
  alt = "Logo",
}: {
  className?: string;
  alt?: string;
}) {
  const brandingFn = useServerFn(getMyCompanyBranding);
  const { data } = useQuery({
    queryKey: ["company-branding"],
    queryFn: () => brandingFn(),
    staleTime: 60_000,
  });

  const src = (data as any)?.logoUrl || DEFAULT_LOGO;
  return <img src={src} alt={(data as any)?.companyName || alt} className={className} />;
}
