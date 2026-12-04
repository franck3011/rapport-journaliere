import { PushSettingsCard } from "@/components/PushSettingsCard";
import { Button } from "@/components/ui/button";
import { resetTours } from "@/components/tour/tour-steps";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { createFileRoute, useRouter, Link } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { getMyProfile, updateMyProfile } from "@/lib/reports.functions";
import { getMyCompanyPlan } from "@/lib/company.functions";
import { CompanyLogoCard } from "@/components/CompanyLogoCard";
import { listMyVerificationRequests } from "@/lib/reserved-names.functions";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { RequestVerificationDialog } from "@/components/RequestVerificationDialog";
import { Loader2, LogOut, ShieldCheck, Package } from "lucide-react";
import { useEffect, useState } from "react";

export const Route = createFileRoute("/_authenticated/profile")({
  head: () => ({
    meta: [
      { title: "Profil — DailyBrief" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: ProfilePage,
});

function ProfilePage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const fetchProfile = useServerFn(getMyProfile);
  const updateProfile = useServerFn(updateMyProfile);
  const q = useQuery({ queryKey: ["profile"], queryFn: () => fetchProfile() });
  const listVerif = useServerFn(listMyVerificationRequests);
  const verif = useQuery({ queryKey: ["my-verification-requests"], queryFn: () => listVerif() });
  const [fullName, setFullName] = useState("");
  const [saving, setSaving] = useState(false);
  const [verifCompany, setVerifCompany] = useState("");
  const [verifOpen, setVerifOpen] = useState(false);

  useEffect(() => {
    if (q.data) setFullName(q.data.full_name ?? "");
  }, [q.data]);

  const planFn = useServerFn(getMyCompanyPlan);
  const { data: plan, isLoading: planLoading } = useQuery({
    queryKey: ["my-plan"],
    queryFn: () => planFn(),
  });

  const mut = useMutation({
    mutationFn: (payload: { full_name?: string; avatar_url?: string | null }) =>
      updateProfile({ data: payload }),
    onSuccess: () => {
      toast.success("Profil mis à jour");
      queryClient.invalidateQueries({ queryKey: ["profile"] });
    },
    onError: (e: any) => toast.error(e?.message ?? "Mise à jour impossible"),
    onSettled: () => setSaving(false),
  });

  async function handleSave() {
    setSaving(true);
    mut.mutate({ full_name: fullName });
  }

  async function handleSignOut() {
    await queryClient.cancelQueries();
    queryClient.clear();
    await supabase.auth.signOut();
    toast.success("Déconnecté");
    router.navigate({ to: "/auth", replace: true });
  }

  async function handleAvatarPick(file: File) {
    const { validateUpload, buildSafeStoragePath } = await import("@/lib/upload-validation");
    const check = await validateUpload(file, "report-images");
    if (!check.ok) {
      toast.error(check.reason);
      return;
    }
    const { data: userData } = await supabase.auth.getUser();
    const uid = userData.user?.id ?? "";
    const path = buildSafeStoragePath(uid, check.sanitizedExt);
    const { error } = await supabase.storage
      .from("report-images")
      .upload(path, file, { contentType: file.type, upsert: false });
    if (error) {
      toast.error("Envoi impossible : " + error.message);
      return;
    }
    const { data } = await supabase.storage.from("report-images").createSignedUrl(path, 60 * 60 * 24 * 365);
    mut.mutate({ avatar_url: data?.signedUrl ?? null });
  }

  const p = q.data;

  return (
    <div className="mx-auto w-full max-w-2xl space-y-4 p-4 sm:space-y-6 sm:p-6 lg:p-8">
      <div>
        <h1 className="text-xl sm:text-3xl font-semibold tracking-tight">Profil</h1>
        <p className="text-muted-foreground mt-1">Gérez vos informations personnelles.</p>
      </div>
      <PushSettingsCard />

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3">
        <div className="min-w-0">
          <p className="text-sm font-medium">Guide de prise en main</p>
          <p className="text-xs text-muted-foreground">
            Revoyez les flèches de découverte de l'application.
          </p>
        </div>
        <Button
          size="sm"
          variant="outline"
          onClick={async () => {
            const { data } = await supabase.auth.getUser();
            if (data.user) resetTours(data.user.id);
            toast.success("Guide réactivé : il reviendra sur chaque page.");
          }}
        >
          Revoir le guide
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Informations</CardTitle>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="flex items-center gap-4">
            <Avatar className="h-16 w-16">
              <AvatarImage src={p?.avatar_url ?? undefined} />
              <AvatarFallback>
                {(p?.full_name ?? p?.email ?? "?").slice(0, 2).toUpperCase()}
              </AvatarFallback>
            </Avatar>
            <label className="cursor-pointer">
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleAvatarPick(f);
                  e.target.value = "";
                }}
              />
              <span className="text-sm text-primary hover:underline">
                Changer l'avatar
              </span>
            </label>
          </div>
          <div className="space-y-1.5">
            <Label>Email</Label>
            <Input value={p?.email ?? ""} disabled />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="fullName">Nom complet</Label>
            <Input
              id="fullName"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
            />
          </div>
          <Button onClick={handleSave} disabled={saving}>
            {saving && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
            Enregistrer
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Package className="h-4 w-4 text-primary" />
            Abonnement
          </CardTitle>
          <CardDescription>
            La formule de {plan?.companyName ?? "votre entreprise"}.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {planLoading ? (
            <p className="text-sm text-muted-foreground">Chargement…</p>
          ) : !plan?.companyId ? (
            <p className="text-sm text-muted-foreground">
              Aucune entreprise associée à votre compte.
            </p>
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-lg font-semibold">
                  {plan.currentPlanName ?? "Aucun plan"}
                </span>
                {plan.currentPlanName && (
                  <Badge variant="secondary">
                    {plan.billingCycle === "yearly" ? "Annuel" : "Mensuel"}
                  </Badge>
                )}
                {plan.pendingPlanName && (
                  <Badge variant="outline">Demande en attente : {plan.pendingPlanName}</Badge>
                )}
              </div>

              <p className="text-sm text-muted-foreground">
                {plan.currentPlanName
                  ? "Votre formule détermine les applications accessibles et le nombre de sièges."
                  : "Aucune formule active : toutes les applications restent accessibles jusqu'au choix d'un plan."}
              </p>

              <Button asChild size="sm" variant={plan.isOwner ? "default" : "outline"}>
                <Link to="/plans">
                  {plan.isOwner ? "Gérer mon abonnement" : "Voir les formules"}
                </Link>
              </Button>

              {!plan.isOwner && (
                <p className="text-xs text-muted-foreground">
                  Seul le dirigeant de l'entreprise peut changer de formule.
                </p>
              )}
            </>
          )}
        </CardContent>
      </Card>

      <CompanyLogoCard />

      <Card id="verification" className="hidden">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-primary" />
            Vérification d'identité
          </CardTitle>
          <CardDescription>
            Ouvrez une demande KYC (pièce d'identité + selfie + justificatif d'entreprise) pour utiliser un nom d'entreprise protégé.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-col sm:flex-row gap-2">
            <Input
              placeholder="Nom de l'entreprise à vérifier"
              value={verifCompany}
              onChange={(e) => setVerifCompany(e.target.value)}
            />
            <Button
              onClick={() => {
                if (!verifCompany.trim()) {
                  toast.error("Saisissez un nom d'entreprise");
                  return;
                }
                setVerifOpen(true);
              }}
            >
              Démarrer la vérification
            </Button>
          </div>
          <div className="space-y-2">
            <div className="min-w-0 truncate text-sm font-medium">Mes demandes</div>
            {verif.isLoading && <div className="text-sm text-muted-foreground">Chargement…</div>}
            {!verif.isLoading && (verif.data ?? []).length === 0 && (
              <div className="text-sm text-muted-foreground">Aucune demande pour le moment.</div>
            )}
            <ul className="space-y-2">
              {(verif.data ?? []).map((r) => (
                <li key={r.id} className="flex flex-wrap items-center justify-between rounded-md border border-border px-3 py-2">
                  <div className="min-w-0">
                    <div className="font-medium truncate">{r.requested_name}</div>
                    <div className="text-xs text-muted-foreground">
                      {new Date(r.created_at).toLocaleDateString()}
                      {r.ai_check_status ? ` · IA: ${r.ai_check_status}` : ""}
                    </div>
                  </div>
                  <Badge
                    variant={
                      r.status === "approved" ? "default" : r.status === "rejected" ? "destructive" : "secondary"
                    }
                  >
                    {r.status === "approved" ? "Approuvée" : r.status === "rejected" ? "Refusée" : "En attente"}
                  </Badge>
                </li>
              ))}
            </ul>
          </div>
        </CardContent>
      </Card>
      <RequestVerificationDialog
        open={verifOpen}
        onOpenChange={setVerifOpen}
        companyName={verifCompany}
        onSubmitted={() => {
          setVerifOpen(false);
          setVerifCompany("");
          queryClient.invalidateQueries({ queryKey: ["my-verification-requests"] });
        }}
      />
      <Card>
        <CardContent className="py-5 flex items-center justify-between">
          <div>
            <div className="font-medium">Déconnexion</div>
            <div className="text-sm text-muted-foreground">
              Terminer votre session sur cet appareil.
            </div>
          </div>
          <Button variant="outline" onClick={handleSignOut}>
            <LogOut className="h-4 w-4 mr-2" />
            Se déconnecter
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
