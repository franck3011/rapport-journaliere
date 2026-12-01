import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Button } from "@/components/ui/button";
import { Building2, User, X } from "lucide-react";
import { getMyCompanyBranding } from "@/lib/branding.functions";

const DISMISS_KEY = "dailybrief:solo-banner-dismissed";

/**
 * Un utilisateur peut désormais travailler SANS entreprise : ses rapports lui
 * appartiennent (la table `reports` est liée à `author_id`, pas à une société).
 * On ne force donc plus la création d'entreprise : on la propose, une fois,
 * dans un bandeau que l'on peut masquer.
 *
 * S'il rejoint ensuite une entreprise (invitation ou ajout par e-mail), ce
 * bandeau disparaît de lui-même puisque `companyId` devient renseigné.
 */
export function CompanyGuard() {
  const brandingFn = useServerFn(getMyCompanyBranding);
  const [dismissed, setDismissed] = useState(true);

  useEffect(() => {
    try {
      setDismissed(localStorage.getItem(DISMISS_KEY) === "1");
    } catch {
      setDismissed(false);
    }
  }, []);

  const { data } = useQuery({
    queryKey: ["company-branding"],
    queryFn: () => brandingFn(),
    staleTime: 60_000,
  });

  if (!data || data.companyId || dismissed) return null;

  function dismiss() {
    try {
      localStorage.setItem(DISMISS_KEY, "1");
    } catch {
      // stockage indisponible : le bandeau reviendra à la prochaine visite
    }
    setDismissed(true);
  }

  return (
    <div className="mb-3 flex flex-wrap items-center gap-2 rounded-lg border border-primary/25 bg-primary/5 px-3 py-2 text-sm">
      <User className="h-4 w-4 shrink-0 text-primary" />
      <span className="min-w-0 flex-1">
        Vous utilisez DailyBrief <strong>en solo</strong> — vos rapports vous appartiennent.
      </span>
      <Button asChild size="sm" variant="outline" className="shrink-0">
        <Link to="/company">
          <Building2 className="mr-1.5 h-3.5 w-3.5" />
          Créer une entreprise
        </Link>
      </Button>
      <Button
        size="icon"
        variant="ghost"
        className="h-7 w-7 shrink-0"
        onClick={dismiss}
        aria-label="Masquer ce message"
      >
        <X className="h-3.5 w-3.5" />
      </Button>
    </div>
  );
}
