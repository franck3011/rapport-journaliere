import { useState, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { cn } from "@/lib/utils";

/**
 * Carte dont le contenu se replie sur téléphone.
 *
 * Sur mobile, l'en-tête devient un bouton avec chevron : le formulaire
 * n'occupe plus l'écran tant qu'on n'en a pas besoin. Sur grand écran, la
 * carte reste ouverte et l'en-tête n'est pas cliquable.
 */
export function CollapsibleCard({
  title,
  description,
  icon,
  defaultOpen = false,
  contentClassName,
  children,
}: {
  title: ReactNode;
  description?: ReactNode;
  icon?: ReactNode;
  defaultOpen?: boolean;
  contentClassName?: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <Card>
      <CardHeader className="pb-3">
        <button
          type="button"
          onClick={() => setOpen((value) => !value)}
          aria-expanded={open}
          className="flex w-full items-start gap-2 text-left lg:pointer-events-none lg:cursor-default"
        >
          <span className="min-w-0 flex-1">
            <span className="flex items-center gap-2 text-base font-semibold leading-none tracking-tight">
              {icon}
              {title}
            </span>
            {description && (
              <span className="mt-1 block text-sm text-muted-foreground">{description}</span>
            )}
          </span>
          <ChevronDown
            className={cn(
              "mt-1 h-4 w-4 shrink-0 text-muted-foreground transition-transform lg:hidden",
              open ? "" : "-rotate-90",
            )}
          />
        </button>
      </CardHeader>
      <CardContent className={cn(open ? "block" : "hidden lg:block", contentClassName)}>
        {children}
      </CardContent>
    </Card>
  );
}
