
-- Ejercicios ejecutados y resultados por serie. Tablas, integridad y permisos.

CREATE TABLE public.session_exercise (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    session_id UUID NOT NULL
        REFERENCES public.training_session(id),
    version_exercise_id UUID NOT NULL
        REFERENCES public.version_exercise(id),
    position SMALLINT NOT NULL CHECK (position > 0),
    execution_status TEXT NOT NULL DEFAULT 'pending'
        CHECK (execution_status IN ('pending', 'not_performed')),
    UNIQUE (session_id, version_exercise_id),
    UNIQUE (session_id, position)
);

CREATE TABLE public.set_result (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    session_exercise_id UUID NOT NULL
        REFERENCES public.session_exercise(id),
    version_set_id UUID NOT NULL
        REFERENCES public.version_set(id),
    performed BOOLEAN NOT NULL DEFAULT false,
    actual_load NUMERIC(8,2),
    load_unit TEXT,
    revision BIGINT NOT NULL DEFAULT 1
        CHECK (revision > 0),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),

    UNIQUE (session_exercise_id, version_set_id),

    CHECK (
        (actual_load IS NULL AND load_unit IS NULL)
        OR
        (actual_load >= 0 AND load_unit IN ('kg', 'lb'))
    ),

    CHECK (performed OR actual_load IS NULL)
);

CREATE INDEX idx_session_exercise_session
ON public.session_exercise(session_id);

CREATE INDEX idx_set_result_session_exercise
ON public.set_result(session_exercise_id);

ALTER TABLE public.session_exercise
ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.set_result
ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON
    public.session_exercise,
    public.set_result
FROM PUBLIC, anon, authenticated;

-- Lectura autorizada; escritura mediante función controlada.
GRANT SELECT ON
    public.session_exercise,
    public.set_result
TO authenticated;

CREATE POLICY "client_read_own_session_exercises"
ON public.session_exercise
FOR SELECT TO authenticated
USING (
    EXISTS (
        SELECT 1
        FROM public.training_session AS ts
        JOIN public.client_profile AS cp
          ON cp.id = ts.client_id
        JOIN public.user_profile AS up
          ON up.auth_user_id = cp.account_id
        WHERE ts.id = session_exercise.session_id
          AND cp.account_id = (SELECT auth.uid())
          AND up.role = 'client'
          AND up.status = 'active'
    )
);

CREATE POLICY "client_read_own_set_results"
ON public.set_result
FOR SELECT TO authenticated
USING (
    EXISTS (
        SELECT 1
        FROM public.session_exercise AS se
        JOIN public.training_session AS ts
          ON ts.id = se.session_id
        JOIN public.client_profile AS cp
          ON cp.id = ts.client_id
        JOIN public.user_profile AS up
          ON up.auth_user_id = cp.account_id
        WHERE se.id = set_result.session_exercise_id
          AND cp.account_id = (SELECT auth.uid())
          AND up.role = 'client'
          AND up.status = 'active'
    )
);

-- Crear automáticamente los ejercicios de una sesión nueva.

CREATE FUNCTION private.prepare_session_exercises()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_created INTEGER;
BEGIN
    INSERT INTO public.session_exercise (
        session_id,
        version_exercise_id,
        position
    )
    SELECT
        NEW.id,
        ve.id,
        ve.position
    FROM public.version_exercise AS ve
    WHERE ve.version_day_id = NEW.version_day_id
    ORDER BY ve.position;

    GET DIAGNOSTICS v_created = ROW_COUNT;

    IF v_created = 0 THEN
        RAISE EXCEPTION 'El día no contiene ejercicios';
    END IF;

    RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION
private.prepare_session_exercises()
FROM PUBLIC, anon, authenticated;

CREATE TRIGGER prepare_exercises_after_session_start
AFTER INSERT ON public.training_session
FOR EACH ROW
EXECUTE FUNCTION private.prepare_session_exercises();

-- Preparar también las sesiones que ya existían.

INSERT INTO public.session_exercise (
    session_id,
    version_exercise_id,
    position
)
SELECT
    ts.id,
    ve.id,
    ve.position
FROM public.training_session AS ts
JOIN public.version_exercise AS ve
  ON ve.version_day_id = ts.version_day_id
ON CONFLICT (session_id, version_exercise_id)
DO NOTHING;

CREATE FUNCTION private.save_training_results(
    p_session_id UUID,
    p_entries JSONB
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_actor UUID := auth.uid();
    v_entry JSONB;
    v_set_id UUID;
    v_session_exercise_id UUID;
    v_saved_id UUID;

    v_seen UUID[] := ARRAY[]::UUID[];

    v_performed BOOLEAN;
    v_load_text TEXT;
    v_load NUMERIC;
    v_unit TEXT;

    v_expected_revision BIGINT;
    v_current_revision BIGINT;
    v_expected_count INTEGER;
BEGIN
    -- Bloquear la sesión durante el guardado.
    -- También comprobar identidad y estado.
    PERFORM 1
    FROM public.training_session AS ts
    JOIN public.client_profile AS cp
      ON cp.id = ts.client_id
    JOIN public.user_profile AS up
      ON up.auth_user_id = cp.account_id
    WHERE ts.id = p_session_id
      AND ts.status = 'open'
      AND cp.account_id = v_actor
      AND up.role = 'client'
      AND up.status = 'active'
    FOR UPDATE OF ts;

    IF NOT FOUND THEN
        RAISE EXCEPTION
            'Sesión inexistente, cerrada o no autorizada';
    END IF;

    IF jsonb_typeof(p_entries)
       IS DISTINCT FROM 'array' THEN
        RAISE EXCEPTION 'Resultados inválidos';
    END IF;

    -- Cantidad de series que realmente tiene ese día.
    SELECT count(*)::INTEGER
    INTO v_expected_count
    FROM public.session_exercise AS se
    JOIN public.version_set AS vs
      ON vs.version_exercise_id = se.version_exercise_id
    WHERE se.session_id = p_session_id;

    IF v_expected_count = 0
       OR jsonb_array_length(p_entries) <> v_expected_count
       OR length(p_entries::TEXT) > 50000 THEN
        RAISE EXCEPTION 'Cantidad de series inválida';
    END IF;

    FOR v_entry IN
        SELECT value FROM jsonb_array_elements(p_entries)
    LOOP
        v_set_id := (v_entry ->> 'setId')::UUID;

        IF v_set_id = ANY(v_seen) THEN
            RAISE EXCEPTION 'Serie duplicada';
        END IF;

        v_seen := array_append(v_seen, v_set_id);

        IF jsonb_typeof(v_entry -> 'performed')
           IS DISTINCT FROM 'boolean' THEN
            RAISE EXCEPTION 'Estado de serie inválido';
        END IF;

        v_performed := (v_entry ->> 'performed')::BOOLEAN;

        v_load_text := nullif(
            btrim(v_entry ->> 'load'), ''
        );

        v_load := NULL;
        v_unit := NULL;

        IF v_load_text IS NOT NULL THEN
            IF v_load_text
               !~ '^[0-9]{1,6}(\.[0-9]{1,2})?$'
               OR NOT v_performed THEN
                RAISE EXCEPTION 'Carga inválida';
            END IF;

            v_load := v_load_text::NUMERIC;
            v_unit := v_entry ->> 'unit';

            IF v_unit IS NULL
               OR v_unit NOT IN ('kg', 'lb') THEN
                RAISE EXCEPTION 'Unidad inválida';
            END IF;
        END IF;

        IF coalesce(
            v_entry ->> 'expectedRevision', ''
        ) !~ '^(0|[1-9][0-9]*)$' THEN
            RAISE EXCEPTION 'Revisión inválida';
        END IF;

        v_expected_revision :=
            (v_entry ->> 'expectedRevision')::BIGINT;

        -- Verificar que la serie pertenezca realmente
        -- al día y entrenamiento de esta alumna.
        SELECT se.id
        INTO v_session_exercise_id
        FROM public.session_exercise AS se
        JOIN public.version_set AS vs
          ON vs.version_exercise_id =
             se.version_exercise_id
        WHERE se.session_id = p_session_id
          AND vs.id = v_set_id;

        IF NOT FOUND THEN
            RAISE EXCEPTION 'Serie no autorizada';
        END IF;

        -- Revisión actual: 0 si todavía no hay registro.
        SELECT revision
        INTO v_current_revision
        FROM public.set_result
        WHERE session_exercise_id =
              v_session_exercise_id
          AND version_set_id = v_set_id;

        IF coalesce(v_current_revision, 0)
           <> v_expected_revision THEN
            RAISE EXCEPTION
                'Datos desactualizados; recargá';
        END IF;

        INSERT INTO public.set_result AS sr (
            session_exercise_id,
            version_set_id,
            performed,
            actual_load,
            load_unit,
            revision,
            updated_at
        )
        VALUES (
            v_session_exercise_id,
            v_set_id,
            v_performed,
            v_load,
            v_unit,
            v_expected_revision + 1,
            clock_timestamp()
        )
        ON CONFLICT (
            session_exercise_id,
            version_set_id
        )
        DO UPDATE SET
            performed = EXCLUDED.performed,
            actual_load = EXCLUDED.actual_load,
            load_unit = EXCLUDED.load_unit,
            revision = sr.revision + 1,
            updated_at = clock_timestamp()
        WHERE sr.revision = v_expected_revision
        RETURNING id INTO v_saved_id;

        IF NOT FOUND THEN
            RAISE EXCEPTION
                'Conflicto de guardado';
        END IF;
    END LOOP;
END;
$$;

REVOKE ALL ON FUNCTION
private.save_training_results(UUID, JSONB)
FROM PUBLIC, anon, authenticated;

GRANT USAGE ON SCHEMA private TO authenticated;

GRANT EXECUTE ON FUNCTION
private.save_training_results(UUID, JSONB)
TO authenticated;

-- Función de entrada para Supabase RPC.
CREATE FUNCTION public.save_training_results(
    p_session_id UUID,
    p_entries JSONB
)
RETURNS VOID
LANGUAGE sql
SECURITY INVOKER
SET search_path = ''
AS $$
    SELECT private.save_training_results(
        p_session_id,
        p_entries
    );
$$;

REVOKE ALL ON FUNCTION
public.save_training_results(UUID, JSONB)
FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION
public.save_training_results(UUID, JSONB)
TO authenticated;