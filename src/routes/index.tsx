import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { appAssetUrl } from "@/lib/app-url";
import { Button } from "@/components/ui/button";
import {
  FileText,
  Users,
  ShieldCheck,
  Sparkles,
  Building2,
  ChevronRight,
  CheckCircle2,
  BarChart3,
  Share2,
  CalendarDays,
  ClipboardList,
  Package,
  Target,
  FolderOpen,
  Receipt,
  MessageSquare,
  Mail,
  FileSignature,
  Lock,
  WifiOff,
  Clock,
} from "lucide-react";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "DailyBrief — Rapports quotidiens & PV pour équipes" },
      {
        name: "description",
        content:
          "DailyBrief : plateforme SaaS pour créer, partager et suivre les rapports quotidiens et procès-verbaux de votre entreprise, avec assistant IA intégré.",
      },
      { property: "og:title", content: "DailyBrief — Rapports quotidiens pour équipes" },
      {
        property: "og:description",
        content:
          "Créez, partagez et suivez les rapports quotidiens et PV de votre équipe. Assistant IA, KYC, partage sécurisé.",
      },
      { name: "twitter:card", content: "summary_large_image" },
      { property: "og:image", content: appAssetUrl("/og-dailybrief.jpg") },
      { name: "twitter:image", content: appAssetUrl("/og-dailybrief.jpg") },
    ],
  }),
  component: LandingPage,
});

function LandingPage() {
  const [authed, setAuthed] = useState(false);
  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => setAuthed(!!data.user));
  }, []);

  return (
    <div className="min-h-dvh bg-background text-foreground">
      <PublicNav authed={authed} />
      <main>
        <Hero authed={authed} />
        <Features />
        <ForWho />
        <HowItWorks />
        <AllModules />
        <Security />
        <Faq authed={authed} />
        <CTA authed={authed} />
      </main>
      <PublicFooter />
    </div>
  );
}

export function PublicNav({ authed }: { authed: boolean }) {
  return (
    <header className="sticky top-0 z-40 border-b border-border/60 bg-background/80 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4">
        <Link to="/" className="flex items-center gap-2 font-semibold">
          <span className="grid h-7 w-7 place-items-center rounded-md bg-primary text-primary-foreground">
            <FileText className="h-4 w-4" />
          </span>
          DailyBrief
        </Link>
        <nav className="hidden gap-6 text-sm text-muted-foreground md:flex">
          <Link to="/pricing" className="hover:text-foreground">Tarifs</Link>
          <a href="/#features" className="hover:text-foreground">Fonctionnalités</a>
          <Link to="/legal/privacy" className="hover:text-foreground">Confidentialité</Link>
        </nav>
        <div className="flex items-center gap-2">
          {authed ? (
            <Button asChild size="sm">
              <Link to="/reports">Mes rapports</Link>
            </Button>
          ) : (
            <>
              <Button asChild variant="ghost" size="sm">
                <Link to="/auth">Se connecter</Link>
              </Button>
              <Button asChild size="sm">
                <Link to="/auth">Commencer</Link>
              </Button>
            </>
          )}
        </div>
      </div>
    </header>
  );
}

function Hero({ authed }: { authed: boolean }) {
  return (
    <section className="relative overflow-hidden border-b border-border/60">
      <div
        aria-hidden
        className="absolute inset-0 -z-10 opacity-60 [background:radial-gradient(60%_50%_at_50%_0%,color-mix(in_oklab,var(--primary)_18%,transparent),transparent_70%)]"
      />
      <div className="mx-auto max-w-6xl px-4 py-20 md:py-28">
        <div className="mx-auto max-w-3xl text-center">
          <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-border bg-card px-3 py-1 text-xs text-muted-foreground">
            <Sparkles className="h-3.5 w-3.5 text-primary" />
            Assistant IA intégré · Made in Côte d'Ivoire
          </div>
          <h1 className="text-2xl sm:text-4xl font-semibold tracking-tight md:text-6xl">
            Les rapports quotidiens de votre équipe, <span className="text-primary">enfin simples</span>.
          </h1>
          <p className="mt-5 text-lg text-muted-foreground md:text-xl">
            DailyBrief centralise les rapports journaliers, les procès-verbaux et les livrables
            de vos collaborateurs. Assistant IA, partage sécurisé, export PDF.
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            {authed ? (
              <Button asChild size="lg">
                <Link to="/apps">
                  Ouvrir mon espace <ChevronRight className="ml-1 h-4 w-4" />
                </Link>
              </Button>
            ) : (
              <>
                <Button asChild size="lg">
                  <Link to="/auth">
                    Créer un compte gratuit <ChevronRight className="ml-1 h-4 w-4" />
                  </Link>
                </Button>
                <Button asChild variant="outline" size="lg">
                  <Link to="/pricing">Voir les tarifs</Link>
                </Button>
              </>
            )}
          </div>
          <p className="mt-4 text-xs text-muted-foreground">
            Sans carte de crédit · Essai gratuit · Connexion Google
          </p>
        </div>
      </div>
    </section>
  );
}

function Features() {
  const items = [
    {
      icon: FileText,
      title: "Rapports quotidiens",
      desc: "Formulaire structuré avec sections, listes, images légendées et pièces jointes.",
    },
    {
      icon: Sparkles,
      title: "Assistant IA",
      desc: "Résumés automatiques, corrections orthographiques, reformulations en un clic.",
    },
    {
      icon: Users,
      title: "Espace entreprise",
      desc: "Invitez vos employés, suivez leur activité, détectez les rapports manquants.",
    },
    {
      icon: Share2,
      title: "Partage sécurisé",
      desc: "Liens partageables avec expiration paramétrable et journal d'audit complet.",
    },
    {
      icon: ShieldCheck,
      title: "KYC & anti-usurpation",
      desc: "Vérification d'identité pour les noms d'entreprises protégés en Côte d'Ivoire.",
    },
    {
      icon: BarChart3,
      title: "Tableau de bord DG",
      desc: "Vue synthétique de l'activité de vos équipes et des rapports en attente.",
    },
  ];
  return (
    <section id="features" className="border-b border-border/60">
      <div className="mx-auto max-w-6xl px-4 py-16 md:py-24">
        <div className="mb-10 max-w-2xl">
          <h2 className="text-3xl font-semibold tracking-tight md:text-4xl">
            Tout ce qu'il faut pour piloter vos équipes
          </h2>
          <p className="mt-3 text-muted-foreground">
            Une plateforme complète, pensée pour les dirigeants et les managers exigeants.
          </p>
        </div>
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {items.map(({ icon: Icon, title, desc }) => (
            <div
              key={title}
              className="group rounded-xl border border-border bg-card p-5 transition-colors hover:border-primary/40"
            >
              <div className="mb-3 inline-flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <Icon className="h-5 w-5" />
              </div>
              <h3 className="font-medium">{title}</h3>
              <p className="mt-1 text-sm text-muted-foreground">{desc}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function ForWho() {
  const rows = [
    {
      icon: Building2,
      title: "PME et grandes équipes",
      points: [
        "Reporting quotidien standardisé",
        "Compte-rendus de réunion (PV)",
        "Historique consultable et exportable",
      ],
    },
    {
      icon: Users,
      title: "Managers & DG",
      points: [
        "Vue d'ensemble des employés actifs",
        "Alertes sur inactivité",
        "Statistiques par période",
      ],
    },
  ];
  return (
    <section className="border-b border-border/60 bg-secondary/30">
      <div className="mx-auto max-w-6xl px-4 py-16 md:py-24">
        <div className="grid gap-4 sm:gap-6 md:grid-cols-2">
          {rows.map(({ icon: Icon, title, points }) => (
            <div key={title} className="rounded-xl border border-border bg-card p-6">
              <div className="mb-3 inline-flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <Icon className="h-5 w-5" />
              </div>
              <h3 className="text-lg font-medium">{title}</h3>
              <ul className="mt-4 space-y-2 text-sm">
                {points.map((p) => (
                  <li key={p} className="flex items-start gap-2">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                    <span className="text-muted-foreground">{p}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}


function HowItWorks() {
  const steps = [
    {
      n: "1",
      title: "Créez votre espace",
      desc: "Le nom de votre entreprise, votre logo et vos couleurs. Vous invitez ensuite vos collaborateurs par e-mail.",
    },
    {
      n: "2",
      title: "Chacun saisit son activité",
      desc: "Rapport du jour, procès-verbal de réunion, planning de la semaine, matériel reçu : chaque personne remplit ce qui la concerne.",
    },
    {
      n: "3",
      title: "Vous validez et partagez",
      desc: "Contrôle de cohérence, validation par la hiérarchie, export PDF à votre en-tête, partage par lien sécurisé.",
    },
  ];

  return (
    <section className="border-b border-border/60">
      <div className="mx-auto max-w-6xl px-4 py-16 md:py-24">
        <div className="mb-10 max-w-2xl">
          <h2 className="text-3xl font-semibold tracking-tight md:text-4xl">
            Opérationnel en trois étapes
          </h2>
          <p className="mt-3 text-muted-foreground">
            Pas de formation, pas d'installation. Vos équipes continuent de travailler, DailyBrief
            garde la trace.
          </p>
        </div>

        <div className="grid gap-4 md:grid-cols-3">
          {steps.map((step) => (
            <div key={step.n} className="rounded-xl border border-border bg-card p-6">
              <span className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-primary/10 text-sm font-semibold text-primary">
                {step.n}
              </span>
              <h3 className="mt-4 font-medium">{step.title}</h3>
              <p className="mt-1 text-sm text-muted-foreground">{step.desc}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function AllModules() {
  const modules = [
    { icon: FileText, title: "Rapports journaliers", desc: "Le compte rendu quotidien de chaque collaborateur." },
    { icon: FileSignature, title: "Procès-verbaux", desc: "Réunions consignées, signées et archivées." },
    { icon: CalendarDays, title: "Planning", desc: "Ce qui est prévu, par chantier et par jour." },
    { icon: ClipboardList, title: "Actions", desc: "Qui fait quoi, pour quand, où en est-on." },
    { icon: BarChart3, title: "Projets", desc: "Jalons, budgets, équipe et documents." },
    { icon: Package, title: "Inventaire", desc: "Matériel rangé par département, avec numéro de série." },
    { icon: FolderOpen, title: "Documents", desc: "Bibliothèque d'entreprise, versions et recherche." },
    { icon: Receipt, title: "Notes de frais", desc: "Dépenses, justificatifs et validation." },
    { icon: Target, title: "Objectifs", desc: "Cibles et réalisé, par personne ou par entreprise." },
    { icon: ShieldCheck, title: "Conformité", desc: "Score calculé sur les données réelles." },
    { icon: MessageSquare, title: "Discussion", desc: "Salon d'équipe et messages privés." },
    { icon: Mail, title: "Messagerie", desc: "Toutes vos boîtes e-mail dans une seule vue." },
  ];

  return (
    <section className="border-b border-border/60 bg-secondary/30">
      <div className="mx-auto max-w-6xl px-4 py-16 md:py-24">
        <div className="mb-10 max-w-2xl">
          <h2 className="text-3xl font-semibold tracking-tight md:text-4xl">
            Douze modules, un seul abonnement
          </h2>
          <p className="mt-3 text-muted-foreground">
            Activez seulement ce dont vous avez besoin. Chaque module se désactive en un clic, sans
            rien perdre des données existantes.
          </p>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {modules.map(({ icon: Icon, title, desc }) => (
            <div key={title} className="flex items-start gap-3 rounded-lg border border-border bg-card p-4">
              <span className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <Icon className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <h3 className="text-sm font-medium">{title}</h3>
                <p className="mt-0.5 text-xs text-muted-foreground">{desc}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function Security() {
  const points = [
    {
      icon: Lock,
      title: "Données cloisonnées",
      desc: "Chaque entreprise ne voit que ses propres données. Le cloisonnement est appliqué par la base elle-même, pas seulement à l'écran.",
    },
    {
      icon: ShieldCheck,
      title: "Rôles et validation",
      desc: "Employé, responsable, direction : chacun voit ce qu'il doit voir. Un rapport passe par la hiérarchie avant d'être validé.",
    },
    {
      icon: WifiOff,
      title: "Saisie hors connexion",
      desc: "Sur un chantier sans réseau, le rapport est conservé et envoyé dès le retour de la connexion.",
    },
    {
      icon: Clock,
      title: "Traçabilité",
      desc: "Chaque validation, modification et partage est horodaté avec son auteur.",
    },
  ];

  return (
    <section className="border-b border-border/60">
      <div className="mx-auto max-w-6xl px-4 py-16 md:py-24">
        <div className="mb-10 max-w-2xl">
          <h2 className="text-3xl font-semibold tracking-tight md:text-4xl">
            Vos informations restent les vôtres
          </h2>
          <p className="mt-3 text-muted-foreground">
            Un rapport d'activité contient des informations sensibles : chiffres, clients, incidents.
            DailyBrief est conçu pour les protéger.
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          {points.map(({ icon: Icon, title, desc }) => (
            <div key={title} className="rounded-xl border border-border bg-card p-6">
              <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <Icon className="h-5 w-5" />
              </span>
              <h3 className="mt-4 font-medium">{title}</h3>
              <p className="mt-1 text-sm text-muted-foreground">{desc}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function Faq({ authed }: { authed: boolean }) {
  const questions = [
    {
      q: "Faut-il installer un logiciel ?",
      a: "Non. DailyBrief fonctionne dans le navigateur, sur ordinateur comme sur téléphone. Il peut aussi être ajouté à l'écran d'accueil pour s'ouvrir comme une application.",
    },
    {
      q: "Combien de temps pour démarrer ?",
      a: "Le temps de créer votre espace et d'inviter vos collaborateurs : moins de dix minutes. Les rapports déjà existants peuvent être importés depuis un PDF.",
    },
    {
      q: "Puis-je utiliser DailyBrief seul, sans entreprise ?",
      a: "Oui. Un compte personnel suffit : vos rapports vous appartiennent. Vous pourrez rejoindre une entreprise plus tard, par invitation.",
    },
    {
      q: "Que deviennent mes données si j'arrête ?",
      a: "Vous pouvez exporter vos rapports en PDF et en CSV à tout moment. Aucune donnée n'est retenue en otage : elles vous appartiennent.",
    },
    {
      q: "L'assistant IA invente-t-il des informations ?",
      a: "Il rédige à partir de ce que vous décrivez et des données réelles de votre entreprise. Quand une information manque, il laisse la case vide plutôt que de l'inventer.",
    },
  ];

  return (
    <section className="border-b border-border/60 bg-secondary/30">
      <div className="mx-auto max-w-3xl px-4 py-16 md:py-24">
        <h2 className="text-3xl font-semibold tracking-tight md:text-4xl">Questions fréquentes</h2>
        <p className="mt-3 text-muted-foreground">
          Les réponses aux questions que l'on nous pose le plus souvent.
        </p>

        <div className="mt-8 divide-y divide-border rounded-xl border border-border bg-card">
          {questions.map((item) => (
            <details key={item.q} className="group p-4">
              <summary className="flex cursor-pointer items-center justify-between gap-3 text-sm font-medium marker:content-none">
                {item.q}
                <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-90" />
              </summary>
              <p className="mt-2 text-sm text-muted-foreground">{item.a}</p>
            </details>
          ))}
        </div>

        <p className="mt-6 text-sm text-muted-foreground">
          Une autre question ?{" "}
          <Link to={authed ? "/apps" : "/pricing"} className="text-primary hover:underline">
            {authed ? "Ouvrir mon espace" : "Voir les tarifs"}
          </Link>
          .
        </p>
      </div>
    </section>
  );
}

function CTA({ authed }: { authed: boolean }) {
  return (
    <section>
      <div className="mx-auto max-w-4xl px-4 py-16 text-center md:py-24">
        <h2 className="text-3xl font-semibold tracking-tight md:text-4xl">
          Prêt à structurer les rapports de votre équipe ?
        </h2>
        <p className="mx-auto mt-4 max-w-xl text-muted-foreground">
          Créez votre compte, invitez vos collaborateurs et démarrez en quelques minutes.
        </p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Button asChild size="lg">
            <Link to={authed ? "/apps" : "/auth"}>
              {authed ? "Ouvrir mon espace" : "Créer un compte"}
            </Link>
          </Button>
          <Button asChild variant="outline" size="lg">
            <Link to="/pricing">Voir les tarifs</Link>
          </Button>
        </div>
      </div>
    </section>
  );
}

export function PublicFooter() {
  return (
    <footer className="border-t border-border/60 bg-background">
      <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-4 py-8 text-sm text-muted-foreground md:flex-row">
        <div className="flex items-center gap-2">
          <span className="grid h-6 w-6 place-items-center rounded-md bg-primary text-primary-foreground">
            <FileText className="h-3.5 w-3.5" />
          </span>
          <span>© {new Date().getFullYear()} DailyBrief</span>
        </div>
        <nav className="flex flex-wrap items-center gap-4">
          <Link to="/pricing" className="hover:text-foreground">Tarifs</Link>
          <Link to="/legal/privacy" className="hover:text-foreground">Confidentialité</Link>
          <Link to="/legal/terms" className="hover:text-foreground">CGU</Link>
          <Link to="/auth" className="hover:text-foreground">Se connecter</Link>
        </nav>
      </div>
    </footer>
  );
}
