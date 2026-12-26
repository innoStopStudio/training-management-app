-- Edición segura de la plantilla reutilizable.
-- Las copias en borrador y las versiones publicadas son independientes.
-- Una sola transacción actualiza encabezado, días, ejercicios y series.
CREATE OR REPLACE FUNCTION private.update_training_template(
    p_template_id uuid,
    p_expected_updated_at timestamptz,
    p_name text,
    p_days jsonb
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_actor uuid := auth.uid();
  v_original public.routine_template%ROWTYPE;
  v_day jsonb;
  v_item jsonb;
  v_set jsonb;
  v_day_id uuid;
  v_item_id uuid;
  v_exercise_id uuid;
  v_day_pos int := 0;
  v_item_pos int;
  v_set_number int;
  v_reps int;
  v_rir_text text;
  v_rir numeric(3,1);
BEGIN
  IF v_actor IS NULL OR NOT EXISTS (
      SELECT 1 FROM public.user_profile
      WHERE auth_user_id = v_actor AND role = 'coach' AND status = 'active'
  ) THEN
    RAISE EXCEPTION 'Acceso no autorizado';
  END IF;

  SELECT * INTO v_original FROM public.routine_template
    WHERE id = p_template_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Plantilla no encontrada'; END IF;
  IF v_original.updated_at IS DISTINCT FROM p_expected_updated_at THEN
    RAISE EXCEPTION 'La plantilla cambió en otra pestaña. Recargá antes de editar';
  END IF;
  IF coalesce(length(btrim(p_name)), 0) NOT BETWEEN 1 AND 120 THEN
    RAISE EXCEPTION 'Nombre inválido';
  END IF;
  IF jsonb_typeof(p_days) IS DISTINCT FROM 'array' OR
    jsonb_array_length(p_days) NOT BETWEEN 1 AND 7 OR
    length(p_days::text) > 50000 THEN
    RAISE EXCEPTION 'Estructura de plantilla inválida';
  END IF;

  -- FK de los hijos no tienen cascada: borrar primero series, luego ejercicios y días.
  DELETE FROM public.template_set ts
    USING public.template_exercise te, public.template_day td
    WHERE ts.template_exercise_id = te.id
      AND te.template_day_id = td.id AND td.template_id = p_template_id;
  DELETE FROM public.template_exercise te
    USING public.template_day td
    WHERE te.template_day_id = td.id AND td.template_id = p_template_id;
  DELETE FROM public.template_day WHERE template_id = p_template_id;

  FOR v_day IN SELECT value FROM jsonb_array_elements(p_days) LOOP
    v_day_pos := v_day_pos + 1;
    IF coalesce(length(btrim(v_day->>'label')),0) NOT BETWEEN 1 AND 80 OR
       jsonb_typeof(v_day->'exercises') IS DISTINCT FROM 'array' OR
       jsonb_array_length(v_day->'exercises') NOT BETWEEN 1 AND 12 THEN
      RAISE EXCEPTION 'Día inválido';
    END IF;
    INSERT INTO public.template_day(template_id,position,label)
      VALUES(p_template_id,v_day_pos,btrim(v_day->>'label')) RETURNING id INTO v_day_id;
    v_item_pos := 0;
    FOR v_item IN SELECT value FROM jsonb_array_elements(v_day->'exercises') LOOP
      v_item_pos := v_item_pos + 1;
      v_exercise_id := (v_item->>'exerciseId')::uuid;
      IF NOT EXISTS(SELECT 1 FROM public.exercise WHERE id=v_exercise_id AND is_active=true) THEN
        RAISE EXCEPTION 'Ejercicio no activo o inexistente';
      END IF;
      IF coalesce(length(btrim(v_item->>'tempo')),0) NOT BETWEEN 1 AND 80 OR
         jsonb_typeof(v_item->'sets') IS DISTINCT FROM 'array' OR
         jsonb_array_length(v_item->'sets') NOT BETWEEN 1 AND 12 THEN
        RAISE EXCEPTION 'Ejercicio inválido';
      END IF;
      INSERT INTO public.template_exercise(template_day_id, exercise_id, position, tempo)
        VALUES (v_day_id,v_exercise_id,v_item_pos,btrim(v_item->>'tempo')) RETURNING id INTO v_item_id;
      v_set_number := 0;
      FOR v_set IN SELECT value FROM jsonb_array_elements(v_item->'sets') LOOP
        v_set_number := v_set_number + 1;
        IF coalesce(v_set->>'reps','') !~ '^[0-9]{1,4}$' THEN
          RAISE EXCEPTION 'Repeticiones inválidas';
        END IF;
        v_reps := (v_set->>'reps')::int;
        IF v_reps NOT BETWEEN 1 AND 1000 THEN RAISE EXCEPTION 'Repeticiones fuera de rango'; END IF;
        v_rir_text := nullif(btrim(v_set->>'rir'),'');
        v_rir := NULL;
        IF v_rir_text IS NOT NULL THEN
          IF v_rir_text !~ '^[0-9]{1,2}(\.[0-9])?$' THEN RAISE EXCEPTION 'RIR inválido'; END IF;
          v_rir := v_rir_text::numeric;
        END IF;
        INSERT INTO public.template_set(template_exercise_id,set_number,prescribed_reps,rir)
          VALUES(v_item_id,v_set_number,v_reps,v_rir);
      END LOOP;
    END LOOP;
  END LOOP;
  UPDATE public.routine_template
     SET name=btrim(p_name), updated_at=clock_timestamp()
     WHERE id=p_template_id;
  RETURN p_template_id;
END;
$$;
REVOKE ALL ON FUNCTION private.update_training_template(uuid,timestamptz,text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION private.update_training_template(uuid,timestamptz,text,jsonb) TO authenticated;
CREATE OR REPLACE FUNCTION public.update_training_template(
  p_template_id uuid,
  p_expected_updated_at timestamptz,
  p_name text,
  p_days jsonb
)
RETURNS uuid
LANGUAGE sql
SECURITY INVOKER
SET search_path = ''
AS $$
  SELECT private.update_training_template(p_template_id,p_expected_updated_at,p_name,p_days);
$$;
REVOKE ALL ON FUNCTION public.update_training_template(uuid,timestamptz,text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.update_training_template(uuid,timestamptz,text,jsonb) TO authenticated;
