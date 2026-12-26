-- Read-only authorization verification on the synthetic demo.
-- Run as database owner. SET LOCAL ROLE simulates authorization after login,
-- not a real Auth JWT or browser session; the DO block writes no data.
DO $verify$
DECLARE coach_id uuid; collab_id uuid; a_id uuid; b_id uuid;
        a_client uuid; b_client uuid; a_version uuid; b_version uuid; a_session uuid; b_versions integer; b_sessions integer;
BEGIN
 SELECT id INTO STRICT coach_id FROM auth.users WHERE email='coach@portfolio-demo.example';
 SELECT id INTO STRICT collab_id FROM auth.users WHERE email='collaborator@portfolio-demo.example';
 SELECT id INTO STRICT a_id FROM auth.users WHERE email='client-a@portfolio-demo.example';
 SELECT id INTO STRICT b_id FROM auth.users WHERE email='client-b@portfolio-demo.example';
 SELECT id INTO STRICT a_client FROM public.client_profile WHERE account_id=a_id;
 SELECT id INTO STRICT b_client FROM public.client_profile WHERE account_id=b_id;
 SELECT rv.id INTO STRICT a_version FROM public.routine_version rv JOIN public.client_routine cr ON cr.id=rv.routine_id WHERE cr.client_id=a_client AND rv.valid_to IS NULL;
 SELECT rv.id INTO STRICT b_version FROM public.routine_version rv JOIN public.client_routine cr ON cr.id=rv.routine_id WHERE cr.client_id=b_client AND rv.valid_to IS NULL;
 SELECT id INTO STRICT a_session FROM public.training_session WHERE client_id=a_client AND status='closed';
 SELECT count(*) INTO b_versions FROM public.routine_version rv JOIN public.client_routine cr ON cr.id=rv.routine_id WHERE cr.client_id=b_client;
 SELECT count(*) INTO b_sessions FROM public.training_session WHERE client_id=b_client AND status='closed';
 IF NOT ((b_versions=1 AND b_sessions=0) OR (b_versions=2 AND b_sessions=1)) THEN RAISE EXCEPTION 'Unexpected demo B fixture state'; END IF;
 PERFORM set_config('request.jwt.claim.sub',coach_id::text,true);
 SET LOCAL ROLE authenticated;
 IF (SELECT count(*) FROM public.client_profile) <> 2 THEN RAISE EXCEPTION 'Coach cannot see both clients'; END IF;
 IF NOT EXISTS (SELECT 1 FROM public.training_session WHERE id=a_session) THEN RAISE EXCEPTION 'Coach cannot read closed history'; END IF;
 RESET ROLE;
 PERFORM set_config('request.jwt.claim.sub',a_id::text,true);
 SET LOCAL ROLE authenticated;
 IF (SELECT count(*) FROM public.client_profile) <> 1 OR NOT EXISTS (SELECT 1 FROM public.client_profile WHERE id=a_client) THEN RAISE EXCEPTION 'Client A profile isolation failed'; END IF;
 IF (SELECT count(*) FROM public.routine_version) <> 1 OR NOT EXISTS (SELECT 1 FROM public.routine_version WHERE id=a_version) THEN RAISE EXCEPTION 'Client A routine isolation failed'; END IF;
 IF NOT EXISTS (SELECT 1 FROM public.training_session WHERE id=a_session) THEN RAISE EXCEPTION 'Client A cannot see own history'; END IF;
 IF (SELECT count(*) FROM public.version_day)<>2 OR (SELECT count(*) FROM public.version_exercise)<>4 OR (SELECT count(*) FROM public.version_set)<>9 THEN RAISE EXCEPTION 'Client A hierarchy isolation failed'; END IF;
 RESET ROLE;
 PERFORM set_config('request.jwt.claim.sub',b_id::text,true);
 SET LOCAL ROLE authenticated;
 IF (SELECT count(*) FROM public.client_profile)<>1 OR NOT EXISTS (SELECT 1 FROM public.client_profile WHERE id=b_client) THEN RAISE EXCEPTION 'Client B profile isolation failed'; END IF;
 IF (SELECT count(*) FROM public.routine_version)<>b_versions OR NOT EXISTS(SELECT 1 FROM public.routine_version WHERE id=b_version) THEN RAISE EXCEPTION 'Client B routine isolation failed'; END IF;
 IF EXISTS (SELECT 1 FROM public.training_session WHERE id=a_session) OR EXISTS (SELECT 1 FROM public.set_result sr JOIN public.session_exercise se ON se.id=sr.session_exercise_id WHERE se.session_id=a_session) OR (SELECT count(*) FROM public.training_session)<>b_sessions OR (SELECT count(*) FROM public.set_result)<>b_sessions*4 THEN RAISE EXCEPTION 'Client B history isolation failed'; END IF;
 IF (SELECT count(*) FROM public.version_day)<>b_versions OR (SELECT count(*) FROM public.version_exercise)<>2*b_versions OR (SELECT count(*) FROM public.version_set)<>4*b_versions THEN RAISE EXCEPTION 'Client B hierarchy isolation failed'; END IF;
 RESET ROLE;
 PERFORM set_config('request.jwt.claim.sub',collab_id::text,true);
 SET LOCAL ROLE authenticated;
 IF (SELECT count(*) FROM public.client_profile)<>1 OR NOT EXISTS (SELECT 1 FROM public.client_profile WHERE id=a_client) THEN RAISE EXCEPTION 'Collaborator assignment isolation failed'; END IF;
 IF NOT EXISTS (SELECT 1 FROM public.training_session WHERE id=a_session) OR EXISTS (SELECT 1 FROM public.routine_version WHERE id=b_version) THEN RAISE EXCEPTION 'Collaborator history isolation failed'; END IF;
 IF (SELECT count(*) FROM public.version_day)<>2 OR (SELECT count(*) FROM public.version_set)<>9 THEN RAISE EXCEPTION 'Collaborator hierarchy isolation failed'; END IF;
 RESET ROLE;
 PERFORM set_config('request.jwt.claim.sub','',true);
 SET LOCAL ROLE anon;
 BEGIN
   IF EXISTS (SELECT 1 FROM public.client_profile) THEN RAISE EXCEPTION 'Anonymous access not blocked'; END IF;
 EXCEPTION WHEN insufficient_privilege THEN NULL;
 END;
 RESET ROLE;
END
$verify$;
