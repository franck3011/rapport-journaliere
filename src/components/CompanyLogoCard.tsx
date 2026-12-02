import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Building2, ChevronRight } from "lucide-react";
import { getMyCompanyBranding } from "@/lib/branding.functions";

/**
 * Raccourci vers le module « Papier en-tête ».
 *
 * L'édition (logo, coordonnées, filigrane, pied de page) se fait désormais dans
 * une page dédiée avec aperçu en temps réel : /company/letterhead
 */
export function CompanyLogoCard() {
  const brandingFn = useServerFn(getMyCompanyBranding);
  const { data } = useQuery({
    queryKey: ["company-branding"],
    queryFn: () => brandingFn(),
  });

  if (!data?.companyId) return null;

  const logo = data.logoUrl;

  return (
    <Card>
      <CardContent className="flex flex-wrap items-center gap-3 py-4">
        <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-lg border bg-muted/40">
          {logo ? (
            <img src={logo} alt="Logo de l'entreprise" className="h-full w-full object-contain" />
          ) : (
            <Building2 className="h-5 w-5 text-muted-foreground" />
          )}
        </div>

        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium">Papier en-tête</p>
          <p className="truncate text-xs text-muted-foreground">
            Logo, coordonnées, filigrane et pied de page — avec aperçu
          </p>
        </div>

        <Button asChild size="sm" variant="outline" className="shrink-0">
          <Link to="/company/letterhead">
            Ouvrir
            <ChevronRight className="ml-1 h-4 w-4" />
          </Link>
        </Button>
      </CardContent>
    </Card>
  );
}
