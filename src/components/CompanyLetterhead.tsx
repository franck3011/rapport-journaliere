import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { getMyCompanyBranding } from "@/lib/branding.functions";

/**
 * Papier en-tête affiché sous le logo, dans l'application.
 * Seules les lignes renseignées apparaissent.
 */
export function CompanyLetterhead({ className = "" }: { className?: string }) {
  const brandingFn = useServerFn(getMyCompanyBranding);
  const { data } = useQuery({
    queryKey: ["company-branding"],
    queryFn: () => brandingFn(),
    staleTime: 60_000,
  });

  const head = (data as any)?.letterhead ?? {};
  const lines = [head.address, head.phone, head.email, head.website, head.legalId]
    .map((value) => String(value ?? "").trim())
    .filter(Boolean);

  if (lines.length === 0) return null;

  return (
    <div className={`space-y-0.5 text-[11px] leading-snug text-muted-foreground ${className}`}>
      {lines.map((line, index) => (
        <div key={index}>{line}</div>
      ))}
    </div>
  );
}
