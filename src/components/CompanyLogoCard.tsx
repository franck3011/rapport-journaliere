import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Building2, Loader2, Save, Trash2, Upload } from "lucide-react";
import { getMyCompanyBranding, setCompanyLogo, setCompanyLetterhead } from "@/lib/branding.functions";
import { supabase } from "@/integrations/supabase/client";
import { setBrandingLogo, setBrandingLetterhead } from "@/lib/branding";

type Letterhead = {
  address: string;
  phone: string;
  email: string;
  website: string;
  legalId: string;
  footer: string;
  watermarkUrl: string;
};

const EMPTY_HEAD: Letterhead = {
  address: "",
  phone: "",
  email: "",
  website: "",
  legalId: "",
  footer: "",
  watermarkUrl: "",
};

/**
 * Identité de l'entreprise : logo (documents) et papier en-tête (coordonnées
 * imprimées sous le logo). Réservé au propriétaire — un membre ne change pas
 * l'identité de la société.
 */
export function CompanyLogoCard() {
  const qc = useQueryClient();
  const getFn = useServerFn(getMyCompanyBranding);
  const setLogoFn = useServerFn(setCompanyLogo);
  const setHeadFn = useServerFn(setCompanyLetterhead);
  const [busy, setBusy] = useState(false);
  const [head, setHead] = useState<Letterhead>(EMPTY_HEAD);

  const { data: branding } = useQuery({
    queryKey: ["company-branding"],
    queryFn: () => getFn(),
  });

  useEffect(() => {
    const lh = (branding as any)?.letterhead ?? {};
    setHead({
      address: lh.address ?? "",
      phone: lh.phone ?? "",
      email: lh.email ?? "",
      website: lh.website ?? "",
      legalId: lh.legalId ?? "",
      footer: lh.footer ?? "",
      watermarkUrl: lh.watermarkUrl ?? "",
    });
  }, [branding]);

  const saveLogo = useMutation({
    mutationFn: (logoUrl: string | null) => setLogoFn({ data: { logoUrl } }),
    onSuccess: async (_data, logoUrl) => {
      setBrandingLogo((logoUrl as string | null) ?? null);
      toast.success("Logo mis à jour");
      await qc.invalidateQueries({ queryKey: ["company-branding"] });
    },
    onError: (e: any) => toast.error(e?.message ?? "Enregistrement impossible"),
  });

  const saveHead = useMutation({
    mutationFn: () => setHeadFn({ data: head }),
    onSuccess: async () => {
      setBrandingLetterhead(head);
      toast.success("Papier en-tête enregistré");
      await qc.invalidateQueries({ queryKey: ["company-branding"] });
    },
    onError: (e: any) => toast.error(e?.message ?? "Enregistrement impossible"),
  });

  async function upload(file: File) {
    if (!branding?.companyId) return;
    if (file.size > 500 * 1024) {
      toast.error("Le logo doit faire moins de 500 Ko.");
      return;
    }
    if (!/^image\/(png|jpeg|webp)$/.test(file.type)) {
      toast.error("Formats acceptés : PNG, JPG ou WebP.");
      return;
    }

    setBusy(true);
    try {
      const ext = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
      const path = `${branding.companyId}/logo-${Date.now()}.${ext}`;
      const { error } = await supabase.storage
        .from("company-assets")
        .upload(path, file, { contentType: file.type, upsert: true });
      if (error) throw new Error(error.message);

      const { data: publicUrl } = supabase.storage.from("company-assets").getPublicUrl(path);
      saveLogo.mutate(publicUrl.publicUrl);
    } catch (e: any) {
      toast.error(e?.message ?? "Téléversement impossible");
    } finally {
      setBusy(false);
    }
  }

  async function uploadWatermark(file: File) {
    if (!branding?.companyId) return;
    if (file.size > 800 * 1024) {
      toast.error("Le filigrane doit faire moins de 800 Ko.");
      return;
    }
    if (!/^image\/(png|jpeg|webp)$/.test(file.type)) {
      toast.error("Formats acceptés : PNG, JPG ou WebP.");
      return;
    }

    setBusy(true);
    try {
      const ext = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
      const path = `${branding.companyId}/watermark-${Date.now()}.${ext}`;
      const { error } = await supabase.storage
        .from("company-assets")
        .upload(path, file, { contentType: file.type, upsert: true });
      if (error) throw new Error(error.message);
      const { data: publicUrl } = supabase.storage.from("company-assets").getPublicUrl(path);
      setHead((prev) => ({ ...prev, watermarkUrl: publicUrl.publicUrl }));
      toast.success("Filigrane prêt — enregistrez l'en-tête.");
    } catch (e: any) {
      toast.error(e?.message ?? "Téléversement impossible");
    } finally {
      setBusy(false);
    }
  }

  if (!branding?.companyId || !branding.isOwner) return null;

  const fields: { key: keyof Letterhead; label: string; placeholder: string }[] = [
    { key: "address", label: "Adresse", placeholder: "Abidjan, Cocody — BP 1234" },
    { key: "phone", label: "Téléphone", placeholder: "+225 07 00 00 00 00" },
    { key: "email", label: "E-mail", placeholder: "contact@entreprise.ci" },
    { key: "website", label: "Site web", placeholder: "www.entreprise.ci" },
    { key: "legalId", label: "Identifiant légal (RCCM / NIF)", placeholder: "CI-ABJ-2026-B-12345" },
    { key: "footer", label: "Pied de page (imprimé en bas de chaque page)", placeholder: "Siège social : Abidjan — RCCM CI-ABJ-2026-B-12345 — NIF 194646" },
  ];

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Building2 className="h-4 w-4 text-primary" />
          Identité de l'entreprise
        </CardTitle>
        <CardDescription>
          Le logo et ces coordonnées apparaissent en tête de tous les documents : rapports,
          plannings, factures et PDF partagés.
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-5">
        {/* Logo */}
        <div className="flex flex-wrap items-center gap-4">
          <div className="flex h-16 w-16 items-center justify-center overflow-hidden rounded-lg border bg-muted/40">
            {branding.logoUrl ? (
              <img src={branding.logoUrl} alt="Logo" className="h-full w-full object-contain" />
            ) : (
              <Building2 className="h-6 w-6 text-muted-foreground" />
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button asChild size="sm" variant="outline" disabled={busy || saveLogo.isPending}>
              <label className="cursor-pointer">
                {busy || saveLogo.isPending ? (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                ) : (
                  <Upload className="mr-2 h-4 w-4" />
                )}
                {branding.logoUrl ? "Changer le logo" : "Ajouter un logo"}
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="hidden"
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    if (file) void upload(file);
                    event.target.value = "";
                  }}
                />
              </label>
            </Button>

            {branding.logoUrl && (
              <Button
                size="sm"
                variant="ghost"
                className="text-destructive"
                onClick={() => saveLogo.mutate(null)}
                disabled={busy || saveLogo.isPending}
              >
                <Trash2 className="mr-2 h-4 w-4" />
                Retirer
              </Button>
            )}
          </div>
        </div>

        {/* Papier en-tête */}
        <div className="space-y-2 border-t pt-4">
          <p className="text-sm font-medium">Papier en-tête</p>
          <div className="grid gap-2 sm:grid-cols-2">
            {fields.map((field) => (
              <label key={field.key} className="space-y-1 text-sm">
                <span className="text-muted-foreground">{field.label}</span>
                <Input
                  value={head[field.key]}
                  placeholder={field.placeholder}
                  onChange={(event) =>
                    setHead((prev) => ({ ...prev, [field.key]: event.target.value }))
                  }
                />
              </label>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2 pt-2">
            <span className="text-sm text-muted-foreground">Filigrane :</span>
            <div className="flex h-10 w-10 items-center justify-center overflow-hidden rounded border bg-muted/40">
              {head.watermarkUrl ? (
                <img src={head.watermarkUrl} alt="Filigrane" className="h-full w-full object-contain" />
              ) : (
                <span className="text-[10px] text-muted-foreground">—</span>
              )}
            </div>
            <Button asChild size="sm" variant="outline" disabled={busy}>
              <label className="cursor-pointer">
                <Upload className="mr-2 h-4 w-4" />
                {head.watermarkUrl ? "Changer" : "Ajouter"}
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="hidden"
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    if (file) void uploadWatermark(file);
                    event.target.value = "";
                  }}
                />
              </label>
            </Button>
            {head.watermarkUrl && (
              <Button
                size="sm"
                variant="ghost"
                className="text-destructive"
                onClick={() => setHead((prev) => ({ ...prev, watermarkUrl: "" }))}
              >
                <Trash2 className="mr-2 h-4 w-4" />
                Retirer
              </Button>
            )}
          </div>

          <div className="flex justify-end pt-1">
            <Button size="sm" onClick={() => saveHead.mutate()} disabled={saveHead.isPending}>
              {saveHead.isPending ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <Save className="mr-2 h-4 w-4" />
              )}
              Enregistrer l'en-tête
            </Button>
          </div>
        </div>

        <p className="text-[11px] text-muted-foreground">
          PNG, JPG ou WebP — 500 Ko maximum. Ces informations n'apparaissent que sur vos documents.
        </p>
      </CardContent>
    </Card>
  );
}
