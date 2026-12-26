-- Run only against the isolated synthetic demo as database owner.
-- Simulated JWT subject and database role; not a real browser login.
-- All mutations are rolled back using a guarded subtransaction.
DO $qa$
DECLARE coach uuid; collab uuid; a uuid; b uuid; bc uuid; t uuid; draft uuid; ver uuid; day_id uuid; s uuid; stamp timestamptz; payload jsonb; receipt jsonb; req uuid:=gen_random_uuid(); blocked boolean;
BEGIN
 SELECT id INTO STRICT coach FROM auth.users WHERE email='coach@portfolio-demo.example' AND email_confirmed_at IS NOT NULL;
 SELECT id INTO STRICT collab FROM auth.users WHERE email='collaborator@portfolio-demo.example' AND email_confirmed_at IS NOT NULL;
 SELECT id INTO STRICT a FROM auth.users WHERE email='client-a@portfolio-demo.example' AND email_confirmed_at IS NOT NULL;
 SELECT id INTO STRICT b FROM auth.users WHERE email='client-b@portfolio-demo.example' AND email_confirmed_at IS NOT NULL;
 SELECT id INTO STRICT bc FROM public.client_profile WHERE account_id=b;
 SELECT id INTO STRICT t FROM public.routine_template WHERE name='Movimiento · Demo B';
 BEGIN
  PERFORM set_config('request.jwt.claim.sub',coach::text,true); SET LOCAL ROLE authenticated;
  draft:=public.copy_template_to_draft(t,bc);
  SELECT updated_at INTO STRICT stamp FROM public.routine_draft WHERE id=draft;
  ver:=public.publish_routine_draft(draft,stamp);
  SELECT id INTO STRICT day_id FROM public.version_day WHERE routine_version_id=ver AND position=1;
  RESET ROLE;
  PERFORM set_config('request.jwt.claim.sub',a::text,true); SET LOCAL ROLE authenticated;
  blocked:=false;
  BEGIN PERFORM public.start_training_day(day_id); EXCEPTION WHEN OTHERS THEN IF SQLERRM NOT ILIKE '%Día no disponible%' THEN RAISE; END IF; blocked:=true; END;
  IF NOT blocked THEN RAISE EXCEPTION 'Cross client start allowed'; END IF;
  RESET ROLE;
  PERFORM set_config('request.jwt.claim.sub',b::text,true); SET LOCAL ROLE authenticated;
  s:=public.start_training_day(day_id);
  IF s IS NULL OR public.start_training_day(day_id) IS DISTINCT FROM s THEN RAISE EXCEPTION 'Session start or resume failed'; END IF;
  SELECT jsonb_agg(jsonb_build_object('setId',vs.id,'performed',true,'load','10.00','unit','kg','expectedRevision',0) ORDER BY vs.id)
  INTO payload FROM public.version_set vs JOIN public.version_exercise ve ON ve.id=vs.version_exercise_id WHERE ve.version_day_id=day_id;
  IF jsonb_array_length(payload)<>4 THEN RAISE EXCEPTION 'Unexpected series'; END IF;
  receipt:=public.save_training_results_once(s,req,payload);
  IF jsonb_array_length(receipt)<>4 OR public.save_training_results_once(s,req,payload) IS DISTINCT FROM receipt THEN RAISE EXCEPTION 'Save or retry failed'; END IF;
  SELECT jsonb_agg(value || '{"expectedRevision":1}'::jsonb) INTO payload FROM jsonb_array_elements(payload);
  IF public.finish_training_session(s,payload,true) IS DISTINCT FROM 'complete' THEN RAISE EXCEPTION 'Close failed'; END IF;
  IF NOT EXISTS(SELECT 1 FROM public.training_session WHERE id=s AND status='closed' AND routine_version_id=ver) THEN RAISE EXCEPTION 'History failed'; END IF;
  RESET ROLE;
  PERFORM set_config('request.jwt.claim.sub',collab::text,true); SET LOCAL ROLE authenticated;
  IF EXISTS(SELECT 1 FROM public.training_session WHERE id=s) THEN RAISE EXCEPTION 'Unassigned collaborator accessed B'; END IF;
  RESET ROLE;
  RAISE SQLSTATE 'ZX999' USING MESSAGE='QA_ROLLBACK_SUCCESS';
 EXCEPTION WHEN SQLSTATE 'ZX999' THEN
  IF SQLERRM <> 'QA_ROLLBACK_SUCCESS' THEN RAISE; END IF;
 END;
 IF EXISTS(SELECT 1 FROM public.training_session WHERE id=s) OR EXISTS(SELECT 1 FROM public.routine_version WHERE id=ver) OR EXISTS(SELECT 1 FROM public.routine_draft WHERE id=draft) THEN RAISE EXCEPTION 'Rollback failed'; END IF;
END $qa$;
SELECT 'PASS: publication, denied cross-client, session resume, save, idempotency, close, history, collaborator isolation; all writes rolled back' AS result;
