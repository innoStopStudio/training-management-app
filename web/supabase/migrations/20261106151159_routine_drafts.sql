
-- Rutinas individuales y borradores.

CREATE TABLE public.client_routine (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    client_id UUID NOT NULL
        REFERENCES public.client_profile(id),
    name TEXT NOT NULL
        CHECK (length(btrim(name)) BETWEEN 1 AND 120),
    source_template_id UUID
        REFERENCES public.routine_template(id),
    is_current BOOLEAN NOT NULL DEFAULT false,
    created_by_user_id UUID NOT NULL
        REFERENCES public.user_profile(auth_user_id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE public.routine_draft (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    routine_id UUID NOT NULL UNIQUE
        REFERENCES public.client_routine(id),
    updated_by_user_id UUID NOT NULL
        REFERENCES public.user_profile(auth_user_id),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE public.draft_day (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    draft_id UUID NOT NULL
        REFERENCES public.routine_draft(id)
        ON DELETE CASCADE,
    position SMALLINT NOT NULL CHECK (position > 0),
    label TEXT NOT NULL
        CHECK (length(btrim(label)) BETWEEN 1 AND 80),
    UNIQUE (draft_id, position)
);

CREATE TABLE public.draft_exercise (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    draft_day_id UUID NOT NULL
        REFERENCES public.draft_day(id)
        ON DELETE CASCADE,
    source_exercise_id UUID NOT NULL
        REFERENCES public.exercise(id),
    exercise_name_snapshot TEXT NOT NULL,
    instructions_snapshot TEXT NOT NULL,
    demo_url_snapshot TEXT,
    position SMALLINT NOT NULL CHECK (position > 0),
    tempo TEXT NOT NULL
        CHECK (length(btrim(tempo)) BETWEEN 1 AND 80),
    UNIQUE (draft_day_id, position)
);

CREATE TABLE public.draft_set (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    draft_exercise_id UUID NOT NULL
        REFERENCES public.draft_exercise(id)
        ON DELETE CASCADE,
    set_number SMALLINT NOT NULL CHECK (set_number > 0),
    prescribed_reps SMALLINT NOT NULL
        CHECK (prescribed_reps BETWEEN 1 AND 1000),
    rir NUMERIC(3,1)
        CHECK (rir IS NULL OR rir BETWEEN 0 AND 99.9),
    UNIQUE (draft_exercise_id, set_number)
);

-- No se permiten escrituras directas desde la aplicación.
ALTER TABLE public.client_routine ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.routine_draft ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.draft_day ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.draft_exercise ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.draft_set ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON
    public.client_routine,
    public.routine_draft,
    public.draft_day,
    public.draft_exercise,
    public.draft_set
FROM PUBLIC, anon, authenticated;

GRANT SELECT ON
    public.client_routine,
    public.routine_draft,
    public.draft_day,
    public.draft_exercise,
    public.draft_set
TO authenticated;

-- Por ahora solamente la entrenadora consulta los borradores.
CREATE POLICY "coach_read_routines"
ON public.client_routine
FOR SELECT TO authenticated
USING (
    EXISTS (
        SELECT 1 FROM public.user_profile AS up
        WHERE up.auth_user_id = (SELECT auth.uid())
          AND up.role = 'coach'
          AND up.status = 'active'
    )
);

CREATE POLICY "coach_read_drafts"
ON public.routine_draft
FOR SELECT TO authenticated
USING (
    EXISTS (
        SELECT 1 FROM public.user_profile AS up
        WHERE up.auth_user_id = (SELECT auth.uid())
          AND up.role = 'coach'
          AND up.status = 'active'
    )
);

CREATE POLICY "coach_read_draft_days"
ON public.draft_day
FOR SELECT TO authenticated
USING (
    EXISTS (
        SELECT 1 FROM public.user_profile AS up
        WHERE up.auth_user_id = (SELECT auth.uid())
          AND up.role = 'coach'
          AND up.status = 'active'
    )
);

CREATE POLICY "coach_read_draft_exercises"
ON public.draft_exercise
FOR SELECT TO authenticated
USING (
    EXISTS (
        SELECT 1 FROM public.user_profile AS up
        WHERE up.auth_user_id = (SELECT auth.uid())
          AND up.role = 'coach'
          AND up.status = 'active'
    )
);

CREATE POLICY "coach_read_draft_sets"
ON public.draft_set
FOR SELECT TO authenticated
USING (
    EXISTS (
        SELECT 1 FROM public.user_profile AS up
        WHERE up.auth_user_id = (SELECT auth.uid())
          AND up.role = 'coach'
          AND up.status = 'active'
    )
);

CREATE SCHEMA IF NOT EXISTS private;

CREATE FUNCTION private.copy_template_to_draft(
    p_template_id UUID,
    p_client_id UUID
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_actor UUID := auth.uid();
    v_template_name TEXT;
    v_routine_id UUID;
    v_draft_id UUID;
    v_day_id UUID;
    v_item_id UUID;
    v_day RECORD;
    v_exercise RECORD;
    v_set RECORD;
BEGIN
    -- Solo la entrenadora activa.
    IF v_actor IS NULL OR NOT EXISTS (
        SELECT 1 FROM public.user_profile
        WHERE auth_user_id = v_actor
          AND role = 'coach'
          AND status = 'active'
    ) THEN
        RAISE EXCEPTION 'Operación no autorizada';
    END IF;

    -- La alumna debe existir.
    IF NOT EXISTS (
        SELECT 1 FROM public.client_profile
        WHERE id = p_client_id
    ) THEN
        RAISE EXCEPTION 'Alumna inexistente';
    END IF;

    -- La plantilla debe estar disponible.
    SELECT name INTO v_template_name
    FROM public.routine_template
    WHERE id = p_template_id
      AND is_active = true;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Plantilla no disponible';
    END IF;

    -- Crear la rutina lógica de esa alumna.
    INSERT INTO public.client_routine (
        client_id,
        name,
        source_template_id,
        created_by_user_id
    )
    VALUES (
        p_client_id,
        v_template_name,
        p_template_id,
        v_actor
    )
    RETURNING id INTO v_routine_id;

    -- Crear su borrador privado.
    INSERT INTO public.routine_draft (
        routine_id,
        updated_by_user_id
    )
    VALUES (
        v_routine_id,
        v_actor
    )
    RETURNING id INTO v_draft_id;

    -- Copiar todos los días.
    FOR v_day IN
        SELECT id, position, label
        FROM public.template_day
        WHERE template_id = p_template_id
        ORDER BY position
    LOOP
        INSERT INTO public.draft_day (
            draft_id,
            position,
            label
        )
        VALUES (
            v_draft_id,
            v_day.position,
            v_day.label
        )
        RETURNING id INTO v_day_id;

        -- Copiar los ejercicios y sus indicaciones.
        FOR v_exercise IN
            SELECT
                te.id,
                te.exercise_id,
                te.position,
                te.tempo,
                e.name,
                e.instructions,
                e.demo_url
            FROM public.template_exercise AS te
            JOIN public.exercise AS e
              ON e.id = te.exercise_id
            WHERE te.template_day_id = v_day.id
            ORDER BY te.position
        LOOP
            INSERT INTO public.draft_exercise (
                draft_day_id,
                source_exercise_id,
                exercise_name_snapshot,
                instructions_snapshot,
                demo_url_snapshot,
                position,
                tempo
            )
            VALUES (
                v_day_id,
                v_exercise.exercise_id,
                v_exercise.name,
                v_exercise.instructions,
                v_exercise.demo_url,
                v_exercise.position,
                v_exercise.tempo
            )
            RETURNING id INTO v_item_id;

            -- Copiar cada serie de ese ejercicio.
            FOR v_set IN
                SELECT set_number, prescribed_reps, rir
                FROM public.template_set
                WHERE template_exercise_id = v_exercise.id
                ORDER BY set_number
            LOOP
                INSERT INTO public.draft_set (
                    draft_exercise_id,
                    set_number,
                    prescribed_reps,
                    rir
                )
                VALUES (
                    v_item_id,
                    v_set.set_number,
                    v_set.prescribed_reps,
                    v_set.rir
                );
            END LOOP;
        END LOOP;
    END LOOP;

    RETURN v_draft_id;
END;
$$;

REVOKE ALL ON FUNCTION
private.copy_template_to_draft(UUID, UUID)
FROM PUBLIC, anon, authenticated;

GRANT USAGE ON SCHEMA private TO authenticated;

GRANT EXECUTE ON FUNCTION
private.copy_template_to_draft(UUID, UUID)
TO authenticated;

-- Punto de entrada para Supabase RPC.
CREATE FUNCTION public.copy_template_to_draft(
    p_template_id UUID,
    p_client_id UUID
)
RETURNS UUID
LANGUAGE sql
SECURITY INVOKER
SET search_path = ''
AS $$
    SELECT private.copy_template_to_draft(
        p_template_id,
        p_client_id
    );
$$;

REVOKE ALL ON FUNCTION
public.copy_template_to_draft(UUID, UUID)
FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION
public.copy_template_to_draft(UUID, UUID)
TO authenticated;

CREATE FUNCTION private.save_routine_draft(
    p_draft_id UUID,
    p_expected_updated_at TIMESTAMPTZ,
    p_name TEXT,
    p_days JSONB
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_actor UUID := auth.uid();
    v_routine_id UUID;
    v_day JSONB;
    v_item JSONB;
    v_set JSONB;
    v_reps TEXT;
    v_rir TEXT;
BEGIN
    IF v_actor IS NULL OR NOT EXISTS (
        SELECT 1 FROM public.user_profile
        WHERE auth_user_id = v_actor
          AND role = 'coach'
          AND status = 'active'
    ) THEN
        RAISE EXCEPTION 'Operación no autorizada';
    END IF;

    IF coalesce(length(btrim(p_name)), 0)
       NOT BETWEEN 1 AND 120
       OR jsonb_typeof(p_days) IS DISTINCT FROM 'array'
       OR length(p_days::text) > 50000 THEN
        RAISE EXCEPTION 'Datos inválidos';
    END IF;

    SELECT routine_id INTO v_routine_id
    FROM public.routine_draft
    WHERE id = p_draft_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Borrador inexistente';
    END IF;

    -- Evitar sobrescribir un guardado más reciente.
    UPDATE public.routine_draft
    SET updated_by_user_id = v_actor,
        updated_at = clock_timestamp()
    WHERE id = p_draft_id
      AND updated_at = p_expected_updated_at;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'El borrador fue modificado; actualizá la página';
    END IF;

    UPDATE public.client_routine
    SET name = btrim(p_name)
    WHERE id = v_routine_id;

    IF jsonb_array_length(p_days) <> (
        SELECT count(*) FROM public.draft_day
        WHERE draft_id = p_draft_id
    ) THEN
        RAISE EXCEPTION 'Estructura de días inválida';
    END IF;

    FOR v_day IN
        SELECT value FROM jsonb_array_elements(p_days)
    LOOP
        UPDATE public.draft_day
        SET label = btrim(v_day ->> 'label')
        WHERE id = (v_day ->> 'id')::UUID
          AND draft_id = p_draft_id;

        IF NOT FOUND THEN
            RAISE EXCEPTION 'Día no autorizado';
        END IF;

        IF jsonb_typeof(v_day -> 'exercises')
           IS DISTINCT FROM 'array'
           OR jsonb_array_length(v_day -> 'exercises') <> (
               SELECT count(*)
               FROM public.draft_exercise
               WHERE draft_day_id = (v_day ->> 'id')::UUID
           ) THEN
            RAISE EXCEPTION 'Estructura de ejercicios inválida';
        END IF;

        FOR v_item IN
            SELECT value
            FROM jsonb_array_elements(v_day -> 'exercises')
        LOOP
            UPDATE public.draft_exercise
            SET tempo = btrim(v_item ->> 'tempo')
            WHERE id = (v_item ->> 'id')::UUID
              AND draft_day_id = (v_day ->> 'id')::UUID;

            IF NOT FOUND THEN
                RAISE EXCEPTION 'Ejercicio no autorizado';
            END IF;

            IF jsonb_typeof(v_item -> 'sets')
               IS DISTINCT FROM 'array'
               OR jsonb_array_length(v_item -> 'sets') <> (
                   SELECT count(*)
                   FROM public.draft_set
                   WHERE draft_exercise_id =
                       (v_item ->> 'id')::UUID
               ) THEN
                RAISE EXCEPTION 'Estructura de series inválida';
            END IF;

            FOR v_set IN
                SELECT value
                FROM jsonb_array_elements(v_item -> 'sets')
            LOOP
                v_reps := v_set ->> 'reps';
                v_rir := nullif(
                    btrim(v_set ->> 'rir'), ''
                );

                IF coalesce(v_reps, '')
                   !~ '^[0-9]{1,4}$'
                   OR v_reps::INTEGER NOT BETWEEN 1 AND 1000
                   OR (
                       v_rir IS NOT NULL
                       AND v_rir
                           !~ '^([0-9]|[1-9][0-9])(\.[0-9])?$'
                   ) THEN
                    RAISE EXCEPTION 'Serie inválida';
                END IF;

                UPDATE public.draft_set
                SET prescribed_reps = v_reps::INTEGER,
                    rir = v_rir::NUMERIC
                WHERE id = (v_set ->> 'id')::UUID
                  AND draft_exercise_id =
                      (v_item ->> 'id')::UUID;

                IF NOT FOUND THEN
                    RAISE EXCEPTION 'Serie no autorizada';
                END IF;
            END LOOP;
        END LOOP;
    END LOOP;
END;
$$;

REVOKE ALL ON FUNCTION
private.save_routine_draft(
    UUID, TIMESTAMPTZ, TEXT, JSONB
)
FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION
private.save_routine_draft(
    UUID, TIMESTAMPTZ, TEXT, JSONB
)
TO authenticated;

CREATE FUNCTION public.save_routine_draft(
    p_draft_id UUID,
    p_expected_updated_at TIMESTAMPTZ,
    p_name TEXT,
    p_days JSONB
)
RETURNS VOID
LANGUAGE sql
SECURITY INVOKER
SET search_path = ''
AS $$
    SELECT private.save_routine_draft(
        p_draft_id,
        p_expected_updated_at,
        p_name,
        p_days
    );
$$;

REVOKE ALL ON FUNCTION
public.save_routine_draft(
    UUID, TIMESTAMPTZ, TEXT, JSONB
)
FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION
public.save_routine_draft(
    UUID, TIMESTAMPTZ, TEXT, JSONB
)
TO authenticated;