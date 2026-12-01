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
