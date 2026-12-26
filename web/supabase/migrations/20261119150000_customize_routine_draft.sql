-- Aplicar las bajas explícitas y el guardado del borrador en una sola
-- transacción. La RPC anterior sigue disponible sin cambios.
CREATE OR REPLACE FUNCTION private.save_routine_draft_changes(
    p_draft_id UUID,
    p_expected_updated_at TIMESTAMPTZ,
    p_name TEXT,
    p_days JSONB,
    p_remove_days UUID[],
    p_remove_exercises UUID[],
    p_remove_sets UUID[]
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_actor UUID := auth.uid();
    v_updated_at TIMESTAMPTZ;
    v_count BIGINT;
    v_day JSONB;
    v_item JSONB;
    v_position RECORD;
BEGIN
    IF v_actor IS NULL OR NOT EXISTS (
        SELECT 1 FROM public.user_profile
        WHERE auth_user_id = v_actor
          AND role = 'coach' AND status = 'active'
    ) THEN
        RAISE EXCEPTION 'Operación no autorizada';
    END IF;

    IF coalesce(length(btrim(p_name)), 0) NOT BETWEEN 1 AND 120
       OR jsonb_typeof(p_days) IS DISTINCT FROM 'array'
       OR length(p_days::text) > 50000
       OR p_remove_days IS NULL
       OR p_remove_exercises IS NULL
       OR p_remove_sets IS NULL THEN
        RAISE EXCEPTION 'Datos inválidos';
    END IF;

    -- El guardado previo valida cantidades y pertenencia a cada padre.
    -- Comprobar además que no se repita un ID y que nada quede vacío.
    IF jsonb_array_length(p_days) = 0
       OR jsonb_array_length(p_days) <> (
           SELECT count(DISTINCT (d ->> 'id')::UUID)
           FROM jsonb_array_elements(p_days) AS days(d)
       ) THEN
        RAISE EXCEPTION 'Debe quedar al menos un día válido y sin repetir';
    END IF;

    FOR v_day IN SELECT value FROM jsonb_array_elements(p_days) LOOP
        IF jsonb_typeof(v_day -> 'exercises') IS DISTINCT FROM 'array' THEN
            RAISE EXCEPTION 'Estructura de ejercicios inválida';
        END IF;

        IF jsonb_array_length(v_day -> 'exercises') = 0
           OR jsonb_array_length(v_day -> 'exercises') <> (
               SELECT count(DISTINCT (e ->> 'id')::UUID)
               FROM jsonb_array_elements(v_day -> 'exercises') AS exercises(e)
           ) THEN
            RAISE EXCEPTION 'Cada día debe tener al menos un ejercicio válido y sin repetir';
        END IF;

        FOR v_item IN SELECT value FROM jsonb_array_elements(v_day -> 'exercises') LOOP
            IF jsonb_typeof(v_item -> 'sets') IS DISTINCT FROM 'array' THEN
                RAISE EXCEPTION 'Estructura de series inválida';
            END IF;

            IF jsonb_array_length(v_item -> 'sets') = 0
               OR jsonb_array_length(v_item -> 'sets') <> (
                   SELECT count(DISTINCT (s ->> 'id')::UUID)
                   FROM jsonb_array_elements(v_item -> 'sets') AS sets(s)
               ) THEN
                RAISE EXCEPTION 'Cada ejercicio debe tener al menos una serie válida y sin repetir';
            END IF;
        END LOOP;
    END LOOP;

    -- El mismo candado del borrador serializa el guardado y la publicación.
    SELECT updated_at INTO v_updated_at
    FROM public.routine_draft WHERE id = p_draft_id
    FOR UPDATE;

    IF NOT FOUND OR v_updated_at IS DISTINCT FROM p_expected_updated_at THEN
        RAISE EXCEPTION 'El borrador cambió, actualizá la página'
            USING ERRCODE = '40001';
    END IF;

    -- Solo se borra lo marcado y perteneciente a este borrador. Los hijos
    -- de un día o ejercicio quitado desaparecen por las FK con CASCADE.
    DELETE FROM public.draft_set AS s
    USING public.draft_exercise AS e, public.draft_day AS d
    WHERE s.id = ANY(p_remove_sets)
      AND s.draft_exercise_id = e.id AND e.draft_day_id = d.id
      AND d.draft_id = p_draft_id;
    GET DIAGNOSTICS v_count = ROW_COUNT;
    IF v_count <> cardinality(p_remove_sets) THEN
        RAISE EXCEPTION 'Selección de series inválida';
    END IF;

    DELETE FROM public.draft_exercise AS e
    USING public.draft_day AS d
    WHERE e.id = ANY(p_remove_exercises) AND e.draft_day_id = d.id
      AND d.draft_id = p_draft_id;
    GET DIAGNOSTICS v_count = ROW_COUNT;
    IF v_count <> cardinality(p_remove_exercises) THEN
        RAISE EXCEPTION 'Selección de ejercicios inválida';
    END IF;

    DELETE FROM public.draft_day
    WHERE draft_id = p_draft_id AND id = ANY(p_remove_days);
    GET DIAGNOSTICS v_count = ROW_COUNT;
    IF v_count <> cardinality(p_remove_days) THEN
        RAISE EXCEPTION 'Selección de días inválida';
    END IF;

    -- Esta función actualiza el nombre, las prescripciones y la revisión.
    -- Si la estructura enviada no coincide con lo restante, revierte todo.
    PERFORM private.save_routine_draft(p_draft_id, p_expected_updated_at, p_name, p_days);

    -- Compactar en orden creciente evita chocar con UNIQUE al bajar posiciones.
    IF cardinality(p_remove_days) > 0 THEN
        FOR v_position IN
            SELECT id, position, row_number() OVER (ORDER BY position) AS next_position
            FROM public.draft_day WHERE draft_id = p_draft_id
            ORDER BY position
        LOOP
            IF v_position.position <> v_position.next_position THEN
                UPDATE public.draft_day SET position = v_position.next_position
                WHERE id = v_position.id;
            END IF;
        END LOOP;
    END IF;

    IF cardinality(p_remove_exercises) > 0 THEN
        FOR v_position IN
            SELECT e.id, e.position,
                row_number() OVER (PARTITION BY e.draft_day_id ORDER BY e.position) AS next_position
            FROM public.draft_exercise AS e JOIN public.draft_day AS d ON d.id = e.draft_day_id
            WHERE d.draft_id = p_draft_id
            ORDER BY e.draft_day_id, e.position
        LOOP
            IF v_position.position <> v_position.next_position THEN
                UPDATE public.draft_exercise SET position = v_position.next_position
                WHERE id = v_position.id;
            END IF;
        END LOOP;
    END IF;

    IF cardinality(p_remove_sets) > 0 THEN
        FOR v_position IN
            SELECT s.id, s.set_number,
                row_number() OVER (PARTITION BY s.draft_exercise_id ORDER BY s.set_number) AS next_number
            FROM public.draft_set AS s
            JOIN public.draft_exercise AS e ON e.id = s.draft_exercise_id
            JOIN public.draft_day AS d ON d.id = e.draft_day_id
            WHERE d.draft_id = p_draft_id
            ORDER BY s.draft_exercise_id, s.set_number
        LOOP
            IF v_position.set_number <> v_position.next_number THEN
                UPDATE public.draft_set SET set_number = v_position.next_number
                WHERE id = v_position.id;
            END IF;
        END LOOP;
    END IF;
END;
$$;

REVOKE ALL ON FUNCTION private.save_routine_draft_changes(
    UUID, TIMESTAMPTZ, TEXT, JSONB, UUID[], UUID[], UUID[]
) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION private.save_routine_draft_changes(
    UUID, TIMESTAMPTZ, TEXT, JSONB, UUID[], UUID[], UUID[]
) TO authenticated;

CREATE OR REPLACE FUNCTION public.save_routine_draft_changes(
    p_draft_id UUID,
    p_expected_updated_at TIMESTAMPTZ,
    p_name TEXT,
    p_days JSONB,
    p_remove_days UUID[],
    p_remove_exercises UUID[],
    p_remove_sets UUID[]
)
RETURNS VOID
LANGUAGE sql
SECURITY INVOKER
SET search_path = ''
AS $$
    SELECT private.save_routine_draft_changes(
        p_draft_id, p_expected_updated_at, p_name, p_days,
        p_remove_days, p_remove_exercises, p_remove_sets
    );
$$;

REVOKE ALL ON FUNCTION public.save_routine_draft_changes(
    UUID, TIMESTAMPTZ, TEXT, JSONB, UUID[], UUID[], UUID[]
) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.save_routine_draft_changes(
    UUID, TIMESTAMPTZ, TEXT, JSONB, UUID[], UUID[], UUID[]
) TO authenticated;

NOTIFY pgrst, 'reload schema';
