-- =====================================================================
-- PAPIER EN-TÊTE DE L'ENTREPRISE
--
-- À exécuter MANUELLEMENT dans le SQL Editor.
--
-- Les informations saisies ici s'affichent en tête des rapports (écran + PDF),
-- sous le logo : nom, adresse, téléphone, e-mail, site, identifiants légaux.
-- =====================================================================

alter table public.companies
  add column if not exists letterhead jsonb not null default '{}'::jsonb;

comment on column public.companies.letterhead is
  'Papier en-tête : { address, phone, email, website, legalId } — affiché en tête des documents.';
