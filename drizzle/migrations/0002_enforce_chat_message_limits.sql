CREATE TABLE public.chat_quota_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  subject text NOT NULL,
  kind text NOT NULL CHECK (kind IN ('simple', 'search', 'deep')),
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.chat_quota_events TO service_role;
REVOKE ALL ON public.chat_quota_events FROM anon, authenticated;
ALTER TABLE public.chat_quota_events ENABLE ROW LEVEL SECURITY;
CREATE INDEX chat_quota_events_subject_time ON public.chat_quota_events(subject, created_at);

CREATE OR REPLACE FUNCTION public.check_chat_quota(p_subject text, p_member boolean, p_kind text, p_consume boolean DEFAULT false)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  limits jsonb := CASE WHEN p_member THEN '{"simple":20,"search":15,"deep":10,"total":20}'::jsonb ELSE '{"simple":5,"search":7,"deep":10,"total":22}'::jsonb END;
  counts jsonb;
  mode_count integer;
  total_count integer;
  allowed boolean;
  reset_at timestamptz;
BEGIN
  IF p_kind NOT IN ('simple','search','deep') OR length(p_subject) > 150 OR p_subject NOT LIKE (CASE WHEN p_member THEN 'user:%' ELSE 'guest:%' END) THEN
    RAISE EXCEPTION 'Invalid quota request';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(p_subject, 0));
  DELETE FROM public.chat_quota_events WHERE subject = p_subject AND created_at <= now() - interval '5 hours';
  SELECT jsonb_build_object('simple', count(*) FILTER (WHERE kind = 'simple'), 'search', count(*) FILTER (WHERE kind = 'search'), 'deep', count(*) FILTER (WHERE kind = 'deep'), 'total', count(*)) INTO counts FROM public.chat_quota_events WHERE subject = p_subject;
  mode_count := (counts->>p_kind)::integer;
  total_count := (counts->>'total')::integer;
  allowed := mode_count < (limits->>p_kind)::integer AND total_count < (limits->>'total')::integer;
  IF allowed AND p_consume THEN
    INSERT INTO public.chat_quota_events(subject, kind) VALUES (p_subject, p_kind);
    counts := jsonb_set(jsonb_set(counts, ARRAY[p_kind], to_jsonb(mode_count + 1)), '{total}', to_jsonb(total_count + 1));
  END IF;
  SELECT min(created_at) + interval '5 hours' INTO reset_at FROM public.chat_quota_events WHERE subject = p_subject AND (total_count >= (limits->>'total')::integer OR kind = p_kind);
  RETURN jsonb_build_object('allowed', allowed, 'member', p_member, 'counts', counts, 'limits', limits, 'resetAt', reset_at);
END;
$$;
REVOKE ALL ON FUNCTION public.check_chat_quota(text, boolean, text, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.check_chat_quota(text, boolean, text, boolean) TO service_role;