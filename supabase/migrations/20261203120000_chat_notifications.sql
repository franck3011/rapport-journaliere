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
