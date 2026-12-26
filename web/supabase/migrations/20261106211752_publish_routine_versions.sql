
-- Versiones publicadas de rutinas.

CREATE TABLE public.routine_version (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    routine_id UUID NOT NULL
        REFERENCES public.client_routine(id),

    version_number INTEGER NOT NULL
        CHECK (version_number > 0),

    published_by_user_id UUID NOT NULL
        REFERENCES public.user_profile(auth_user_id),

    published_at TIMESTAMPTZ NOT NULL,
    valid_from TIMESTAMPTZ NOT NULL,
    valid_to TIMESTAMPTZ,

    UNIQUE (routine_id, version_number),

    CHECK (
        valid_to IS NULL
        OR valid_to >= valid_from
    )
);

CREATE UNIQUE INDEX one_current_routine_per_client
ON public.client_routine(client_id)
WHERE is_current = true;

CREATE UNIQUE INDEX one_current_version_per_routine
ON public.routine_version(routine_id)
WHERE valid_to IS NULL;

CREATE TABLE public.version_day (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    routine_version_id UUID NOT NULL
        REFERENCES public.routine_version(id),

    position SMALLINT NOT NULL
        CHECK (position > 0),

    label TEXT NOT NULL
        CHECK (length(btrim(label)) > 0),

    UNIQUE (routine_version_id, position)
);

CREATE TABLE public.version_exercise (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    version_day_id UUID NOT NULL
        REFERENCES public.version_day(id),

    source_exercise_id UUID
        REFERENCES public.exercise(id),

    exercise_name_snapshot TEXT NOT NULL,
    instructions_snapshot TEXT NOT NULL,
    demo_url_snapshot TEXT,

    position SMALLINT NOT NULL
        CHECK (position > 0),

    tempo TEXT NOT NULL
        CHECK (length(btrim(tempo)) > 0),

    UNIQUE (version_day_id, position)
);

CREATE TABLE public.version_set (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    version_exercise_id UUID NOT NULL
        REFERENCES public.version_exercise(id),

    set_number SMALLINT NOT NULL
        CHECK (set_number > 0),

    prescribed_reps SMALLINT NOT NULL
        CHECK (prescribed_reps BETWEEN 1 AND 1000),

    rir NUMERIC(3,1)
        CHECK (rir IS NULL OR rir BETWEEN 0 AND 99.9),

    UNIQUE (version_exercise_id, set_number)
);

-- Estructura mínima de sesiones para controlar publicación.

CREATE TABLE public.training_session (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    client_id UUID NOT NULL
        REFERENCES public.client_profile(id),

    routine_version_id UUID NOT NULL
        REFERENCES public.routine_version(id),

    started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    closed_at TIMESTAMPTZ,

    status TEXT NOT NULL DEFAULT 'open'
        CHECK (status IN ('open', 'closed')),

    completion TEXT
        CHECK (
            completion IS NULL
            OR completion IN (
                'complete',
                'partial',
                'no_exercises'
            )
        ),

    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),

    CHECK (
        (
            status = 'open'
            AND closed_at IS NULL
            AND completion IS NULL
        )
        OR
        (
            status = 'closed'
            AND closed_at IS NOT NULL
            AND completion IS NOT NULL
        )
    )
);

CREATE UNIQUE INDEX one_open_training_per_client
ON public.training_session(client_id)
WHERE status = 'open';

-- Todavía no habilitamos operaciones desde alumnas.
ALTER TABLE public.training_session
ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.training_session
FROM PUBLIC, anon, authenticated;

-- Lectura inicial reservada a la entrenadora.

ALTER TABLE public.routine_version
ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.version_day
ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.version_exercise
ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.version_set
ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON
    public.routine_version,
    public.version_day,
    public.version_exercise,
    public.version_set
FROM PUBLIC, anon, authenticated;

GRANT SELECT ON
    public.routine_version,
    public.version_day,
    public.version_exercise,
    public.version_set
TO authenticated;

CREATE POLICY "coach_read_versions"
ON public.routine_version
FOR SELECT TO authenticated
USING (
    EXISTS (
        SELECT 1 FROM public.user_profile
        WHERE auth_user_id = (SELECT auth.uid())
          AND role = 'coach'
          AND status = 'active'
    )
);

CREATE POLICY "coach_read_version_days"
ON public.version_day
FOR SELECT TO authenticated
USING (
    EXISTS (
        SELECT 1 FROM public.user_profile
        WHERE auth_user_id = (SELECT auth.uid())
          AND role = 'coach'
          AND status = 'active'
    )
);

CREATE POLICY "coach_read_version_exercises"
ON public.version_exercise
FOR SELECT TO authenticated
USING (
    EXISTS (
        SELECT 1 FROM public.user_profile
        WHERE auth_user_id = (SELECT auth.uid())
          AND role = 'coach'
          AND status = 'active'
    )
);

CREATE POLICY "coach_read_version_sets"
ON public.version_set
FOR SELECT TO authenticated
USING (
    EXISTS (
        SELECT 1 FROM public.user_profile
        WHERE auth_user_id = (SELECT auth.uid())
          AND role = 'coach'
          AND status = 'active'
    )
);

CREATE SCHEMA IF NOT EXISTS private;

CREATE FUNCTION private.publish_routine_draft(
    p_draft_id UUID,
    p_expected_updated_at TIMESTAMPTZ
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_actor UUID := auth.uid();
    v_client_id UUID;
    v_routine_id UUID;
    v_updated_at TIMESTAMPTZ;
    v_published_at TIMESTAMPTZ;
    v_version_number INTEGER;
    v_version_id UUID;
    v_day_id UUID;
    v_item_id UUID;
    v_day RECORD;
    v_item RECORD;
    v_set RECORD;
BEGIN
    -- Comprobar que sea la entrenadora.
    IF v_actor IS NULL OR NOT EXISTS (
        SELECT 1
        FROM public.user_profile
        WHERE auth_user_id = v_actor
          AND role = 'coach'
          AND status = 'active'
    ) THEN
        RAISE EXCEPTION 'Operación no autorizada';
    END IF;

    -- Identificar la rutina y la alumna.
    SELECT r.id, r.client_id
    INTO v_routine_id, v_client_id
    FROM public.routine_draft AS d
    JOIN public.client_routine AS r
      ON r.id = d.routine_id
    WHERE d.id = p_draft_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Borrador inexistente';
    END IF;

    -- Bloquear la ficha mientras publicamos.

    PERFORM 1
    FROM public.client_profile
    WHERE id = v_client_id
    FOR UPDATE;

    -- Bloquear y comprobar el borrador.
    SELECT updated_at
    INTO v_updated_at
    FROM public.routine_draft
    WHERE id = p_draft_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Borrador ya procesado';
    END IF;

    IF v_updated_at IS DISTINCT FROM
       p_expected_updated_at THEN
        RAISE EXCEPTION 'El borrador cambió, revisalo.';
    END IF;

    -- No publicar si hay entrenamiento abierto.
    IF EXISTS (
        SELECT 1
        FROM public.training_session
        WHERE client_id = v_client_id
          AND status = 'open'
    ) THEN
        RAISE EXCEPTION
            'No se puede publicar aún, hay un entrenamiento en uso.';
    END IF;

    -- Comprobar que haya contenido.
    IF NOT EXISTS (
        SELECT 1
        FROM public.draft_day
        WHERE draft_id = p_draft_id
    ) THEN
        RAISE EXCEPTION 'Borrador sin días de sesión definidos.';
    END IF;

    v_published_at := clock_timestamp();

    -- Cerrar la vigencia anterior, si existe.
    UPDATE public.routine_version
    SET valid_to = v_published_at
    WHERE valid_to IS NULL
      AND routine_id IN (
          SELECT id
          FROM public.client_routine
          WHERE client_id = v_client_id
      );

    -- Una sola rutina actual por alumna.
    UPDATE public.client_routine
    SET is_current = false
    WHERE client_id = v_client_id
      AND is_current = true;

    UPDATE public.client_routine
    SET is_current = true
    WHERE id = v_routine_id;

    -- Numeración propia de cada rutina lógica.
    SELECT coalesce(max(version_number), 0) + 1
    INTO v_version_number
    FROM public.routine_version
    WHERE routine_id = v_routine_id;

    -- Crear la versión publicada.
    INSERT INTO public.routine_version (
        routine_id,
        version_number,
        published_by_user_id,
        published_at,
        valid_from
    )
    VALUES (
        v_routine_id,
        v_version_number,
        v_actor,
        v_published_at,
        v_published_at
    )
    RETURNING id INTO v_version_id;

    -- Copiar los días (las sesiones).
    FOR v_day IN
        SELECT id, position, label
        FROM public.draft_day
        WHERE draft_id = p_draft_id
        ORDER BY position
    LOOP
        IF NOT EXISTS (
            SELECT 1
            FROM public.draft_exercise
            WHERE draft_day_id = v_day.id
        ) THEN
            RAISE EXCEPTION 'Día (sesión) sin ejercicios';
        END IF;

        INSERT INTO public.version_day (
            routine_version_id,
            position,
            label
        )
        VALUES (
            v_version_id,
            v_day.position,
            v_day.label
        )
        RETURNING id INTO v_day_id;

        -- Copiar ejercicios, usando sus snapshots.
        FOR v_item IN
            SELECT *
            FROM public.draft_exercise
            WHERE draft_day_id = v_day.id
            ORDER BY position
        LOOP
            IF NOT EXISTS (
                SELECT 1
                FROM public.draft_set
                WHERE draft_exercise_id = v_item.id
            ) THEN
                RAISE EXCEPTION 'Ejercicio sin series';
            END IF;

            INSERT INTO public.version_exercise (
                version_day_id,
                source_exercise_id,
                exercise_name_snapshot,
                instructions_snapshot,
                demo_url_snapshot,
                position,
                tempo
            )
            VALUES (
                v_day_id,
                v_item.source_exercise_id,
                v_item.exercise_name_snapshot,
                v_item.instructions_snapshot,
                v_item.demo_url_snapshot,
                v_item.position,
                v_item.tempo
            )
            RETURNING id INTO v_item_id;

            FOR v_set IN
                SELECT *
                FROM public.draft_set
                WHERE draft_exercise_id = v_item.id
                ORDER BY set_number
            LOOP
                INSERT INTO public.version_set (
                    version_exercise_id,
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

    -- El borrador publicado deja de estar pendiente.
    -- Las tablas hijas usan ON DELETE CASCADE.
    DELETE FROM public.draft_day
    WHERE draft_id = p_draft_id;

    DELETE FROM public.routine_draft
    WHERE id = p_draft_id;

    RETURN v_version_id;
END;
$$;

REVOKE ALL ON FUNCTION
private.publish_routine_draft(UUID, TIMESTAMPTZ)
FROM PUBLIC, anon, authenticated;

GRANT USAGE ON SCHEMA private
TO authenticated;

GRANT EXECUTE ON FUNCTION
private.publish_routine_draft(UUID, TIMESTAMPTZ)
TO authenticated;

-- Punto de entrada para Supabase RPC.
CREATE FUNCTION public.publish_routine_draft(
    p_draft_id UUID,
    p_expected_updated_at TIMESTAMPTZ
)
RETURNS UUID
LANGUAGE sql
SECURITY INVOKER
SET search_path = ''
AS $$
    SELECT private.publish_routine_draft(
        p_draft_id,
        p_expected_updated_at
    );
$$;

REVOKE ALL ON FUNCTION
public.publish_routine_draft(UUID, TIMESTAMPTZ)
FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION
public.publish_routine_draft(UUID, TIMESTAMPTZ)
TO authenticated;