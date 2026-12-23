import { useEffect, useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Loader2, Save, Trash2, Upload, Eye } from "lucide-react";
import {
  getMyCompanyBranding,
  setCompanyLogo,
  setCompanyLetterhead,
} from "@/lib/branding.functions";
import { supabase } from "@/integrations/supabase/client";
import { validateUpload } from "@/lib/upload-validation";
import { setBrandingLogo, setBrandingLetterhead } from "@/lib/branding";

export const Route = createFileRoute("/_authenticated/company/letterhead")({
  component: LetterheadPage,
});

type Head = {
  address: string;
  phone: string;
  email: string;
  website: string;
  legalId: string;
  footer: string;
  watermarkUrl: string;
  nameColor: string;
  addressColor: string;
  phoneColor: string;
  emailColor: string;
  websiteColor: string;
  legalIdColor: string;
  footerColor: string;
};

const EMPTY: Head = {
  address: "",
  phone: "",
  email: "",
  website: "",
  legalId: "",
  footer: "",
  watermarkUrl: "",
  nameColor: "#111827",
  addressColor: "#4b5563",
  phoneColor: "#4b5563",
  emailColor: "#4b5563",
  websiteColor: "#4b5563",
  legalIdColor: "#4b5563",
  footerColor: "#9ca3af",
};

function LetterheadPage() {
  const qc = useQueryClient();
  const brandingFn = useServerFn(getMyCompanyBranding);
  const setLogoFn = useServerFn(setCompanyLogo);
  const setHeadFn = useServerFn(setCompanyLetterhead);

  const { data: branding, isLoading } = useQuery({
    queryKey: ["company-branding"],
    queryFn: () => brandingFn(),
  });

  const [head, setHead] = useState<Head>(EMPTY);
  const [busy, setBusy] = useState(false);
  const [logoUrl, setLogoUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!branding) return;
    const lh = (branding as any).letterhead ?? {};
    setHead({
      address: lh.address ?? "",
      phone: lh.phone ?? "",
      email: lh.email ?? "",
      website: lh.website ?? "",
      legalId: lh.legalId ?? "",
      footer: lh.footer ?? "",
      watermarkUrl: lh.watermarkUrl ?? "",
      nameColor: lh.nameColor ?? lh.textColor ?? "#111827",
      addressColor: lh.addressColor ?? lh.textColor ?? "#4b5563",
      phoneColor: lh.phoneColor ?? lh.textColor ?? "#4b5563",
      emailColor: lh.emailColor ?? lh.textColor ?? "#4b5563",
      websiteColor: lh.websiteColor ?? lh.textColor ?? "#4b5563",
      legalIdColor: lh.legalIdColor ?? lh.textColor ?? "#4b5563",
      footerColor: lh.footerColor ?? "#9ca3af",
    });
    setLogoUrl((branding as any).logoUrl ?? null);
  }, [branding]);

  const isOwner = Boolean((branding as any)?.isOwner);
  const companyName = (branding as any)?.companyName ?? "";

  const saveLogo = useMutation({
    mutationFn: (url: string | null) => setLogoFn({ data: { logoUrl: url } }),
    onSuccess: async (_d, url) => {
      setBrandingLogo(url ?? null);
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

  async function upload(file: File, kind: "logo" | "watermark") {
    const companyId = (branding as any)?.companyId;
    if (!companyId) return;
    const max = kind === "logo" ? 500 * 1024 : 800 * 1024;
    if (file.size > max) {
      toast.error(`Image trop lourde (max ${Math.round(max / 1024)} Ko).`);
      return;
    }
    if (!/^image\/(png|jpeg|webp)$/.test(file.type)) {
      toast.error("Formats acceptés : PNG, JPG ou WebP.");
      return;
    }
    // Contrôle du contenu réel : un fichier renommé en .png reste refusé.
    const check = await validateUpload(file, "company-assets");
    if (!check.ok || !check.sniffedMime.startsWith("image/")) {
      toast.error("Fichier image invalide (contenu non reconnu).");
      return;
    }

    setBusy(true);
    try {
      const ext = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
      const path = `${companyId}/${kind}-${Date.now()}.${ext}`;
      const { error } = await supabase.storage
        .from("company-assets")
        .upload(path, file, { contentType: file.type, upsert: true });
      if (error) throw new Error(error.message);

      const { data: pub } = supabase.storage.from("company-assets").getPublicUrl(path);
      if (kind === "logo") {
        setLogoUrl(pub.publicUrl);
        saveLogo.mutate(pub.publicUrl);
      } else {
        setHead((prev) => ({ ...prev, watermarkUrl: pub.publicUrl }));
      }
    } catch (e: any) {
      toast.error(e?.message ?? "Téléversement impossible");
    } finally {
      setBusy(false);
    }
  }

  const rows = useMemo(
    () =>
      [
        { key: "address" as const, text: head.address, color: head.addressColor },
        { key: "phone" as const, text: head.phone, color: head.phoneColor },
        { key: "email" as const, text: head.email, color: head.emailColor },
        { key: "website" as const, text: head.website, color: head.websiteColor },
        { key: "legalId" as const, text: head.legalId, color: head.legalIdColor },
      ].filter((row) => row.text.trim().length > 0),
    [head],
  );

  if (isLoading) return <div className="p-8 text-sm text-muted-foreground">Chargement…</div>;

  if (!isOwner) {
    return (
      <div className="p-4 sm:p-6">
        <Card>
          <CardContent className="py-10 text-center text-sm text-muted-foreground">
            Seul le propriétaire de l'entreprise peut modifier le papier en-tête.
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-6xl space-y-4 p-4 sm:space-y-6 sm:p-6 lg:p-8">
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="min-w-0 text-xl font-semibold tracking-tight sm:text-2xl">Papier en-tête</h1>
        <span className="text-xs text-muted-foreground">
          Appliqué à vos rapports, plannings et factures
        </span>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1fr_400px]">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Informations imprimées</CardTitle>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="flex flex-wrap items-center gap-3 rounded-md border bg-muted/20 p-3">
              <div className="flex h-16 w-16 items-center justify-center overflow-hidden rounded-lg border bg-muted/40">
                {logoUrl ? (
                  <img src={logoUrl} alt="Logo" className="h-full w-full object-contain" />
                ) : (
                  <span className="text-[10px] text-muted-foreground">logo</span>
                )}
              </div>
              <Button asChild size="sm" variant="outline" disabled={busy}>
                <label className="cursor-pointer">
                  <Upload className="mr-2 h-4 w-4" />
                  {logoUrl ? "Changer le logo" : "Ajouter un logo"}
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void upload(f, "logo");
                      e.target.value = "";
                    }}
                  />
                </label>
              </Button>
              {logoUrl && (
                <Button
                  size="sm"
                  variant="ghost"
                  className="text-destructive"
                  onClick={() => {
                    setLogoUrl(null);
                    saveLogo.mutate(null);
                  }}
                >
                  <Trash2 className="mr-2 h-4 w-4" />
                  Retirer
                </Button>
              )}
            </div>

            <ColorLine
              label="Nom de l'entreprise"
              value={head.nameColor}
              onChange={(v) => setHead((p) => ({ ...p, nameColor: v }))}
            />

            <div className="space-y-2">
              <LineField
                label="Adresse"
                value={head.address}
                color={head.addressColor}
                multiline
                onChange={(v) => setHead((p) => ({ ...p, address: v }))}
                onColor={(v) => setHead((p) => ({ ...p, addressColor: v }))}
              />
              <LineField
                label="Téléphone"
                value={head.phone}
                color={head.phoneColor}
                onChange={(v) => setHead((p) => ({ ...p, phone: v }))}
                onColor={(v) => setHead((p) => ({ ...p, phoneColor: v }))}
              />
              <LineField
                label="E-mail"
                value={head.email}
                color={head.emailColor}
                onChange={(v) => setHead((p) => ({ ...p, email: v }))}
                onColor={(v) => setHead((p) => ({ ...p, emailColor: v }))}
              />
              <LineField
                label="Site web"
                value={head.website}
                color={head.websiteColor}
                onChange={(v) => setHead((p) => ({ ...p, website: v }))}
                onColor={(v) => setHead((p) => ({ ...p, websiteColor: v }))}
              />
              <LineField
                label="Identifiant légal (RCCM / NIF)"
                value={head.legalId}
                color={head.legalIdColor}
                onChange={(v) => setHead((p) => ({ ...p, legalId: v }))}
                onColor={(v) => setHead((p) => ({ ...p, legalIdColor: v }))}
              />
            </div>

            <div className="space-y-2 border-t pt-3">
              <LineField
                label="Pied de page (une ligne par retour à la ligne)"
                value={head.footer}
                color={head.footerColor}
                multiline
                rows={3}
                onChange={(v) => setHead((p) => ({ ...p, footer: v }))}
                onColor={(v) => setHead((p) => ({ ...p, footerColor: v }))}
              />
            </div>

            <div className="flex flex-wrap items-center gap-3 rounded-md border border-dashed p-4">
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
                  {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Upload className="mr-2 h-4 w-4" />}
                  {head.watermarkUrl ? "Changer" : "Ajouter"}
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void upload(f, "watermark");
                      e.target.value = "";
                    }}
                  />
                </label>
              </Button>
              {head.watermarkUrl && (
                <Button
                  size="sm"
                  variant="ghost"
                  className="text-destructive"
                  onClick={() => setHead((p) => ({ ...p, watermarkUrl: "" }))}
                >
                  <Trash2 className="mr-2 h-4 w-4" />
                  Retirer
                </Button>
              )}
            </div>

            <div className="flex justify-end">
              <Button onClick={() => saveHead.mutate()} disabled={saveHead.isPending}>
                {saveHead.isPending ? (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                ) : (
                  <Save className="mr-2 h-4 w-4" />
                )}
                Enregistrer
              </Button>
            </div>
          </CardContent>
        </Card>

        <Card className="lg:sticky lg:top-4 lg:self-start">
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-base">
              <Eye className="h-4 w-4 text-primary" />
              Aperçu en temps réel
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div
              className="relative mx-auto w-full overflow-hidden rounded-sm border bg-white shadow-sm"
              style={{ aspectRatio: "210 / 297" }}
            >
              {head.watermarkUrl && (
                <img
                  src={head.watermarkUrl}
                  alt=""
                  className="pointer-events-none absolute left-1/2 top-1/2 w-2/3 -translate-x-1/2 -translate-y-1/2 opacity-[0.08]"
                />
              )}

              <div className="relative p-4">
                <div className="flex items-start justify-between gap-2">
                  {logoUrl ? (
                    <img src={logoUrl} alt="" className="h-12 w-auto object-contain" />
                  ) : (
                    <div className="h-12 w-16 rounded border border-dashed" />
                  )}
                  <div className="text-right text-[7px] leading-tight text-neutral-500">
                    <div>RÉPUBLIQUE DE CÔTE D'IVOIRE</div>
                    <div>Union · Discipline · Travail</div>
                  </div>
                </div>

                <div className="mt-2 space-y-0.5">
                  {companyName && (
                    <div className="text-[9px] font-semibold" style={{ color: head.nameColor }}>
                      {companyName}
                    </div>
                  )}
                  {rows.map((row) => (
                    <div
                      key={row.key}
                      className="whitespace-pre-line text-[7px] leading-tight"
                      style={{ color: row.color }}
                    >
                      {row.text}
                    </div>
                  ))}
                </div>

                <div className="mt-6 border-b border-dashed pb-1">
                  <div className="h-2 w-3/5 rounded bg-neutral-200" />
                  <div className="mt-1 h-1.5 w-2/5 rounded bg-neutral-100" />
                </div>
                <div className="mt-2 space-y-1">
                  {[90, 100, 85, 95, 70].map((w, i) => (
                    <div key={i} className="h-1 rounded bg-neutral-100" style={{ width: `${w}%` }} />
                  ))}
                </div>
              </div>

              {head.footer && (
                <div className="absolute inset-x-0 bottom-2 px-4">
                  <div
                    className="whitespace-pre-line border-t pt-1 text-center text-[6px] leading-tight"
                    style={{ color: head.footerColor }}
                  >
                    {head.footer}
                  </div>
                </div>
              )}
            </div>

            <p className="mt-2 text-center text-[11px] text-muted-foreground">
              Aperçu indicatif — le PDF reprend ces éléments à l'échelle réelle.
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function ColorLine({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <div className="flex items-center gap-2 text-sm">
      <span className="text-muted-foreground">{label}</span>
      <input
        type="color"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="h-7 w-10 cursor-pointer rounded border border-input bg-background"
      />
      <span className="font-mono text-xs text-muted-foreground">{value}</span>
    </div>
  );
}

function LineField({
  label,
  value,
  color,
  onChange,
  onColor,
  multiline = false,
  rows = 2,
}: {
  label: string;
  value: string;
  color: string;
  onChange: (value: string) => void;
  onColor: (value: string) => void;
  multiline?: boolean;
  rows?: number;
}) {
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between gap-2">
        <span className="min-w-0 truncate text-xs text-muted-foreground">{label}</span>
        <label className="flex shrink-0 items-center gap-1.5">
          <span className="font-mono text-[10px] text-muted-foreground">{color}</span>
          <input
            type="color"
            value={color}
            onChange={(e) => onColor(e.target.value)}
            title="Couleur de cette ligne"
            className="h-7 w-9 cursor-pointer rounded border border-input bg-background"
          />
        </label>
      </div>
      {multiline ? (
        <textarea
          value={value}
          rows={rows}
          onChange={(e) => onChange(e.target.value)}
          className="w-full resize-y rounded-md border border-input bg-background px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
        />
      ) : (
        <Input value={value} onChange={(e) => onChange(e.target.value)} />
      )}
    </div>
  );
}
