-- =====================================================================
-- BUCKET DES LOGOS D'ENTREPRISE
--
-- À exécuter MANUELLEMENT. La table `companies.logo_url` existait déjà, mais
-- aucun bucket ne l'alimentait : l'envoi échouait en « new row violates
-- row-level security policy ».
--
-- Chemin utilisé par l'application : <company_id>/logo-<timestamp>.<ext>
-- =====================================================================

-- 1. Le bucket, public en lecture : le logo apparaît dans l'application et
--    dans les PDF envoyés aux clients.
insert into storage.buckets (id, name, public)
values ('company-assets', 'company-assets', true)
on conflict (id) do update set public = true;

-- 2. Lecture publique des objets de ce bucket uniquement.
drop policy if exists "company assets public read" on storage.objects;
create policy "company assets public read" on storage.objects
  for select
  using (bucket_id = 'company-assets');

-- 3. Écriture : tout membre de l'entreprise dont l'identifiant forme le
--    premier dossier du chemin. `company_members` est la source fiable
--    d'appartenance (companies.owner_id peut être NULL sur les anciennes lignes).
drop policy if exists "company assets owner insert" on storage.objects;
drop policy if exists "company assets owner update" on storage.objects;
drop policy if exists "company assets owner delete" on storage.objects;
drop policy if exists "company assets member write" on storage.objects;
drop policy if exists "company assets member update" on storage.objects;
drop policy if exists "company assets member delete" on storage.objects;

create policy "company assets member write" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'company-assets'
    and exists (
      select 1
      from public.company_members m
      where m.user_id = auth.uid()
        and m.company_id::text = (storage.foldername(name))[1]
    )
  );

create policy "company assets member update" on storage.objects
  for update to authenticated
  using (
    bucket_id = 'company-assets'
    and exists (
      select 1
      from public.company_members m
      where m.user_id = auth.uid()
        and m.company_id::text = (storage.foldername(name))[1]
    )
  );

create policy "company assets member delete" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'company-assets'
    and exists (
      select 1
      from public.company_members m
      where m.user_id = auth.uid()
        and m.company_id::text = (storage.foldername(name))[1]
    )
  );
