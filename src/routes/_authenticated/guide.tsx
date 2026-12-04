import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Compass, Footprints, ChevronRight, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { resetTours, startTour, TOURS } from "@/components/tour/tour-steps";

export const Route = createFileRoute("/_authenticated/guide")({
  head: () => ({
    meta: [
      { title: "Guide — DailyBrief" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: GuidePage,
});

function GuidePage() {
  const navigate = useNavigate();

  const { data: userId } = useQuery({
    queryKey: ["guide-user"],
    queryFn: async () => {
      const { data } = await supabase.auth.getUser();
      return data.user?.id ?? null;
    },
  });

  function launch(tourId: string, path: string) {
    // On se place d'abord sur la page concernée, puis on lance les flèches.
    if (path !== "/") void navigate({ to: path as any });
    setTimeout(() => startTour(tourId), path === "/" ? 120 : 500);
  }

  return (
    <div className="mx-auto w-full max-w-4xl space-y-4 p-4 sm:space-y-6 sm:p-6 lg:p-8">
      <header className="flex flex-wrap items-center gap-2">
        <h1 className="flex items-center gap-2 text-xl font-semibold tracking-tight sm:text-2xl">
          <Compass className="h-5 w-5 text-primary" />
          Guide
        </h1>
        <span className="text-xs text-muted-foreground">
          Les visites guidées de l'application
        </span>
      </header>

      <p className="text-sm text-muted-foreground">
        Chaque guide affiche des flèches et un projecteur sur les éléments à utiliser.
        Ils apparaissent automatiquement une première fois ; vous pouvez les rejouer ici.
      </p>

      <div className="grid gap-3 sm:grid-cols-2">
        {TOURS.map((tour) => (
          <Card key={tour.id}>
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-2 text-base">
                <Footprints className="h-4 w-4 text-primary" />
                {tour.label}
              </CardTitle>
              <CardDescription>
                {tour.steps.length} étape{tour.steps.length > 1 ? "s" : ""}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Button
                size="sm"
                variant="outline"
                className="w-full justify-between"
                onClick={() => launch(tour.id, tour.path)}
              >
                Démarrer
                <ChevronRight className="h-4 w-4" />
              </Button>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <CardContent className="flex flex-wrap items-center justify-between gap-2 py-4">
          <div className="min-w-0">
            <p className="text-sm font-medium">Tout réafficher</p>
            <p className="text-xs text-muted-foreground">
              Les guides se relanceront d'eux-mêmes à la prochaine visite de chaque page.
            </p>
          </div>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              if (userId) resetTours(userId);
              toast.success("Guides réactivés.");
            }}
          >
            <RotateCcw className="mr-2 h-4 w-4" />
            Réinitialiser
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
