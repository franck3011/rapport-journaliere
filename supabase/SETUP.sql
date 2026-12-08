-- ============================================================================
-- INSTALLATION COMPLETE — a executer UNE SEULE FOIS dans le SQL Editor
-- Script rejouable : le relancer ne provoque aucune erreur.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 20261201120000_security_hardening.sql
-- ---------------------------------------------------------------------------
-- Remove permissive rules left behind by the initial report-sharing schema.
-- PostgreSQL combines permissive RLS policies with OR, so newer owner/share
-- policies did not override these broad authenticated-read policies.
DROP POLICY IF EXISTS "Reports viewable by authenticated" ON public.reports;
DROP POLICY IF EXISTS "Sections viewable by authenticated" ON public.report_sections;
DROP POLICY IF EXISTS "Bullets viewable by authenticated" ON public.section_bullets;
DROP POLICY IF EXISTS "Images viewable by authenticated" ON public.report_images;
DROP POLICY IF EXISTS "Report images readable by authenticated" ON storage.objects;
DROP POLICY IF EXISTS "report-images authenticated read" ON storage.objects;

-- Public report access is served through token-checking server functions.
REVOKE SELECT ON public.reports FROM anon;
REVOKE SELECT ON public.report_sections FROM anon;
REVOKE SELECT ON public.section_bullets FROM anon;
REVOKE SELECT ON public.report_images FROM anon;

-- Consume the shared per-user 24-hour AI quota atomically. The advisory lock
-- prevents parallel requests from all passing the count before inserting.
DROP POLICY IF EXISTS "ai usage select own" ON public.ai_usage_events;
DROP POLICY IF EXISTS "ai usage insert own" ON public.ai_usage_events;
REVOKE ALL ON public.ai_usage_events FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.consume_ai_usage_event()
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  caller uuid := auth.uid();
  event_count bigint;
BEGIN
  IF caller IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended(caller::text, 0));

  SELECT count(*)
    INTO event_count
    FROM public.ai_usage_events
   WHERE user_id = caller
     AND created_at >= now() - interval '24 hours';

  IF event_count >= 80 THEN
    RETURN false;
  END IF;

  INSERT INTO public.ai_usage_events (user_id) VALUES (caller);
  RETURN true;
END;
$function$;

REVOKE ALL ON FUNCTION public.consume_ai_usage_event() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.consume_ai_usage_event() TO authenticated;

-- ---------------------------------------------------------------------------
-- 20261201150000_company_logo_bucket.sql
-- ---------------------------------------------------------------------------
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

-- ---------------------------------------------------------------------------
-- 20261201170000_company_letterhead.sql
-- ---------------------------------------------------------------------------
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

-- ---------------------------------------------------------------------------
-- 20261203120000_chat_notifications.sql
-- ---------------------------------------------------------------------------
-- ============================================================================
-- NOTIFICATIONS DE LA DISCUSSION ET DES AFFECTATIONS
--
-- À exécuter MANUELLEMENT dans le SQL Editor, une seule fois.
-- Le script est idempotent : le relancer ne provoque pas d'erreur.
--
-- Objet :
--   1. autoriser deux nouveaux types de notification
--   2. créer une notification à chaque message reçu
--   3. créer une notification quand une action est assignée à quelqu'un
--   4. publier les tables pour le temps réel
-- ============================================================================

-- 1. Types supplémentaires -----------------------------------------------------
alter table public.notifications
  drop constraint if exists notifications_type_check;

alter table public.notifications
  add constraint notifications_type_check
  check (type in (
    'report_submitted', 'report_approved', 'report_rejected',
    'report_commented', 'report_shared', 'task_assigned',
    'chat_message', 'action_assigned'
  ));

-- 2. Notification à chaque message --------------------------------------------
create or replace function public.notify_chat_message()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  auteur text;
begin
  select coalesce(nullif(trim(p.full_name), ''), split_part(u.email, '@', 1), 'Un collègue')
    into auteur
  from auth.users u
  left join public.profiles p on p.id = u.id
  where u.id = new.sender_id;

  if new.recipient_id is not null then
    -- message privé : seul le destinataire est notifié
    insert into public.notifications (user_id, type, title, body, actor_id)
    values (new.recipient_id, 'chat_message', auteur || ' vous a écrit', left(new.body, 140), new.sender_id);
  else
    -- salon général : tous les membres sauf l'auteur
    insert into public.notifications (user_id, type, title, body, actor_id)
    select m.user_id, 'chat_message', auteur || ' a écrit dans le salon général', left(new.body, 140), new.sender_id
    from public.company_members m
    where m.company_id = new.company_id
      and m.user_id <> new.sender_id;
  end if;

  return new;
end;
$$;

drop trigger if exists notify_chat_message_trigger on public.company_chat_messages;
create trigger notify_chat_message_trigger
  after insert on public.company_chat_messages
  for each row execute function public.notify_chat_message();

-- 3. Notification d'affectation ------------------------------------------------
create or replace function public.notify_action_assigned()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.owner_id is null or new.owner_id = new.created_by then
    return new;
  end if;

  -- à la création, ou seulement quand le propriétaire change
  if tg_op = 'UPDATE' and old.owner_id = new.owner_id then
    return new;
  end if;

  insert into public.notifications (user_id, type, title, body, actor_id)
  values (
    new.owner_id,
    'action_assigned',
    'Une action vous a été assignée',
    new.title || coalesce(' — pour le ' || to_char(new.due_date, 'DD/MM/YYYY'), ''),
    new.created_by
  );

  return new;
end;
$$;

drop trigger if exists notify_action_assigned_insert on public.report_actions;
create trigger notify_action_assigned_insert
  after insert on public.report_actions
  for each row execute function public.notify_action_assigned();

drop trigger if exists notify_action_assigned_update on public.report_actions;
create trigger notify_action_assigned_update
  after update of owner_id on public.report_actions
  for each row execute function public.notify_action_assigned();

-- 4. Temps réel ----------------------------------------------------------------
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public'
      and tablename = 'company_chat_messages'
  ) then
    alter publication supabase_realtime add table public.company_chat_messages;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public'
      and tablename = 'report_actions'
  ) then
    alter publication supabase_realtime add table public.report_actions;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public'
      and tablename = 'notifications'
  ) then
    alter publication supabase_realtime add table public.notifications;
  end if;
end $$;

alter table public.report_actions replica identity full;

-- ---------------------------------------------------------------------------
-- 20261203140000_push_subscriptions.sql
-- ---------------------------------------------------------------------------
-- ============================================================================
-- ABONNEMENTS AUX NOTIFICATIONS PUSH
--
-- À exécuter MANUELLEMENT dans le SQL Editor.
-- Idempotent : peut être relancé sans erreur.
--
-- Chaque navigateur qui accepte les notifications enregistre ici son
-- abonnement. L'application s'en sert pour prévenir même quand elle est fermée.
-- ============================================================================

create table if not exists public.push_subscriptions (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users(id) on delete cascade,
  endpoint    text not null unique,
  p256dh      text not null,
  auth        text not null,
  user_agent  text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index if not exists push_subscriptions_user_idx
  on public.push_subscriptions (user_id);

alter table public.push_subscriptions enable row level security;

-- Chacun gère ses propres abonnements ; l'envoi passe par le serveur.
drop policy if exists "push_subscriptions_select_own" on public.push_subscriptions;
create policy "push_subscriptions_select_own" on public.push_subscriptions
  for select to authenticated using (auth.uid() = user_id);

drop policy if exists "push_subscriptions_insert_own" on public.push_subscriptions;
create policy "push_subscriptions_insert_own" on public.push_subscriptions
  for insert to authenticated with check (auth.uid() = user_id);

drop policy if exists "push_subscriptions_update_own" on public.push_subscriptions;
create policy "push_subscriptions_update_own" on public.push_subscriptions
  for update to authenticated using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "push_subscriptions_delete_own" on public.push_subscriptions;
create policy "push_subscriptions_delete_own" on public.push_subscriptions
  for delete to authenticated using (auth.uid() = user_id);

grant select, insert, update, delete on public.push_subscriptions to authenticated;
grant all on public.push_subscriptions to service_role;

notify pgrst, 'reload schema';
