-- ADMINISTRATIVE SEED FOR AN EMPTY, ISOLATED DEMO DATABASE ONLY.
-- Create the four confirmed Auth users through Supabase Auth first.
-- This does not create credentials, send email, or write to auth.users.
-- All profile/fitness records below are invented.
DO $seed$
DECLARE
  coach_id uuid; collaborator_id uuid; a_id uuid; b_id uuid;
  client_a uuid; client_b uuid;
  exercise_a uuid; exercise_b uuid; exercise_c uuid; exercise_d uuid;
  template_a uuid; template_b uuid; draft_a uuid; draft_b uuid;
  version_a uuid; version_b uuid; day_a uuid; session_a uuid;
  payload jsonb; stamp timestamptz;
BEGIN
  IF EXISTS (SELECT 1 FROM public.user_profile)
     OR EXISTS (SELECT 1 FROM public.client_profile)
     OR EXISTS (SELECT 1 FROM public.exercise)
     OR EXISTS (SELECT 1 FROM public.routine_template)
     OR (SELECT count(*) FROM auth.users) <> 4 THEN
    RAISE EXCEPTION 'Seed refused: requires an otherwise empty isolated demo with exactly four Auth accounts';
  END IF;
  SELECT id INTO STRICT coach_id FROM auth.users WHERE email='coach@portfolio-demo.example' AND email_confirmed_at IS NOT NULL;
  SELECT id INTO STRICT collaborator_id FROM auth.users WHERE email='collaborator@portfolio-demo.example' AND email_confirmed_at IS NOT NULL;
  SELECT id INTO STRICT a_id FROM auth.users WHERE email='client-a@portfolio-demo.example' AND email_confirmed_at IS NOT NULL;
  SELECT id INTO STRICT b_id FROM auth.users WHERE email='client-b@portfolio-demo.example' AND email_confirmed_at IS NOT NULL;
  INSERT INTO public.user_profile(auth_user_id,role,display_name)
  VALUES (coach_id,'coach','Entrenadora Demo'),(collaborator_id,'collaborator','Colaboradora Demo');

  -- Execute the actual coach RPCs with a transaction-local simulated auth claim.
  PERFORM set_config('request.jwt.claim.sub',coach_id::text,true);
  IF auth.uid() IS DISTINCT FROM coach_id THEN RAISE EXCEPTION 'Auth claim was not set'; END IF;
  client_a := public.create_client_with_assignment('Alma','Demo','client-a@portfolio-demo.example','1995-03-10','Demo','Demo','Demo','Ciudad Demo','0000000000',165,'Ocupación ficticia');
  client_b := public.create_client_with_assignment('Vera','Demo','client-b@portfolio-demo.example','1998-08-15','Demo','Demo','Demo','Ciudad Demo','0000000000',170,'Ocupación ficticia');
  PERFORM public.record_client_invitation(client_a,a_id);
  PERFORM public.record_client_invitation(client_b,b_id);
  PERFORM public.reassign_client_responsible(client_a,collaborator_id);

  PERFORM set_config('request.jwt.claim.sub',a_id::text,true);
  IF public.activate_invited_client() IS DISTINCT FROM client_a THEN RAISE EXCEPTION 'Client A activation failed'; END IF;
  PERFORM set_config('request.jwt.claim.sub',b_id::text,true);
  IF public.activate_invited_client() IS DISTINCT FROM client_b THEN RAISE EXCEPTION 'Client B activation failed'; END IF;

  PERFORM set_config('request.jwt.claim.sub',coach_id::text,true);
  INSERT INTO public.exercise(name,instructions) VALUES ('Sentadilla con mancuerna','Ejercicio de ejemplo. Movimiento controlado.') RETURNING id INTO exercise_a;
  INSERT INTO public.exercise(name,instructions) VALUES ('Remo con mancuerna','Ejercicio de ejemplo. Controlar el movimiento.') RETURNING id INTO exercise_b;
  INSERT INTO public.exercise(name,instructions) VALUES ('Puente de glúteos','Ejercicio de ejemplo. Ejecución controlada.') RETURNING id INTO exercise_c;
  INSERT INTO public.exercise(name,instructions) VALUES ('Press de hombros','Ejercicio de ejemplo. Movimiento controlado.') RETURNING id INTO exercise_d;
  template_a := public.create_training_template('Fuerza · Demo A',jsonb_build_array(
    jsonb_build_object('label','Día 1 · Tren inferior','exercises',jsonb_build_array(
      jsonb_build_object('exerciseId',exercise_a,'tempo','2-1-2','sets',jsonb_build_array(jsonb_build_object('reps',10,'rir',2),jsonb_build_object('reps',10,'rir',2),jsonb_build_object('reps',8,'rir',1))),
      jsonb_build_object('exerciseId',exercise_c,'tempo','2-1-2','sets',jsonb_build_array(jsonb_build_object('reps',12,'rir',2),jsonb_build_object('reps',12,'rir',2))))),
    jsonb_build_object('label','Día 2 · Tren superior','exercises',jsonb_build_array(
      jsonb_build_object('exerciseId',exercise_b,'tempo','2-1-2','sets',jsonb_build_array(jsonb_build_object('reps',10,'rir',2),jsonb_build_object('reps',10,'rir',2))),
      jsonb_build_object('exerciseId',exercise_d,'tempo','2-1-2','sets',jsonb_build_array(jsonb_build_object('reps',8,'rir',2),jsonb_build_object('reps',8,'rir',2)))))));
  template_b := public.create_training_template('Movimiento · Demo B',jsonb_build_array(
    jsonb_build_object('label','Día 1 · Rutina general','exercises',jsonb_build_array(
      jsonb_build_object('exerciseId',exercise_a,'tempo','2-1-2','sets',jsonb_build_array(jsonb_build_object('reps',8,'rir',2),jsonb_build_object('reps',8,'rir',2))),
      jsonb_build_object('exerciseId',exercise_b,'tempo','2-1-2','sets',jsonb_build_array(jsonb_build_object('reps',10,'rir',2),jsonb_build_object('reps',10,'rir',2)))))));
  draft_a := public.copy_template_to_draft(template_a,client_a);
  SELECT updated_at INTO STRICT stamp FROM public.routine_draft WHERE id=draft_a;
  version_a := public.publish_routine_draft(draft_a,stamp);
  draft_b := public.copy_template_to_draft(template_b,client_b);
  SELECT updated_at INTO STRICT stamp FROM public.routine_draft WHERE id=draft_b;
  version_b := public.publish_routine_draft(draft_b,stamp);
  SELECT id INTO STRICT day_a FROM public.version_day WHERE routine_version_id=version_a AND position=1;

  -- Generate a fictional closed workout through the actual domain RPCs.
  PERFORM set_config('request.jwt.claim.sub',a_id::text,true);
  session_a := public.start_training_day(day_a);
  SELECT jsonb_agg(jsonb_build_object('setId',vs.id,'performed',true,'load',CASE WHEN ve.source_exercise_id=exercise_a THEN '8.00' ELSE '0' END,'unit','kg','expectedRevision',0))
    INTO payload
  FROM public.version_set vs JOIN public.version_exercise ve ON ve.id=vs.version_exercise_id WHERE ve.version_day_id=day_a;
  IF public.finish_training_session(session_a,payload,true) IS DISTINCT FROM 'complete' THEN RAISE EXCEPTION 'Demo workout was not closed'; END IF;
  PERFORM set_config('request.jwt.claim.sub','',true);
END
$seed$;
