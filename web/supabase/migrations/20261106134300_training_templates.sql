
-- Plantillas reutilizables y prescripción por serie.

CREATE TABLE public.routine_template (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL
        CHECK (length(btrim(name)) BETWEEN 1 AND 120),
    created_by_user_id UUID NOT NULL
        REFERENCES public.user_profile(auth_user_id),
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE public.template_day (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    template_id UUID NOT NULL
        REFERENCES public.routine_template(id),
    position SMALLINT NOT NULL CHECK (position > 0),
    label TEXT NOT NULL
        CHECK (length(btrim(label)) BETWEEN 1 AND 80),
    UNIQUE (template_id, position)
);

CREATE TABLE public.template_exercise (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    template_day_id UUID NOT NULL
        REFERENCES public.template_day(id),
    exercise_id UUID NOT NULL
        REFERENCES public.exercise(id),
    position SMALLINT NOT NULL CHECK (position > 0),
    tempo TEXT NOT NULL
        CHECK (length(btrim(tempo)) BETWEEN 1 AND 80),
    UNIQUE (template_day_id, position)
);

CREATE TABLE public.template_set (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    template_exercise_id UUID NOT NULL
        REFERENCES public.template_exercise(id),
    set_number SMALLINT NOT NULL CHECK (set_number > 0),
    prescribed_reps SMALLINT NOT NULL
        CHECK (prescribed_reps BETWEEN 1 AND 1000),
    rir NUMERIC(3,1),
    UNIQUE (template_exercise_id, set_number)
);

-- Seguridad de las cuatro tablas.
ALTER TABLE public.routine_template
    ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.template_day
    ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.template_exercise
    ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.template_set
    ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON
    public.routine_template,
    public.template_day,
    public.template_exercise,
    public.template_set
FROM PUBLIC, anon, authenticated;

GRANT SELECT ON
    public.routine_template,
    public.template_day,
    public.template_exercise,
    public.template_set
TO authenticated;

-- La entrenadora y colaboradoras activas pueden consultar las plantillas. Las alumnas no.

CREATE POLICY "staff_read_templates"
ON public.routine_template
FOR SELECT TO authenticated
USING (
    EXISTS (
        SELECT 1 FROM public.user_profile AS up
        WHERE up.auth_user_id = (SELECT auth.uid())
          AND up.status = 'active'
          AND up.role IN ('coach', 'collaborator')
    )
);

CREATE POLICY "staff_read_template_days"
ON public.template_day
FOR SELECT TO authenticated
USING (
    EXISTS (
        SELECT 1 FROM public.user_profile AS up
        WHERE up.auth_user_id = (SELECT auth.uid())
          AND up.status = 'active'
          AND up.role IN ('coach', 'collaborator')
    )
);

CREATE POLICY "staff_read_template_exercises"
ON public.template_exercise
FOR SELECT TO authenticated
USING (
    EXISTS (
        SELECT 1 FROM public.user_profile AS up
        WHERE up.auth_user_id = (SELECT auth.uid())
          AND up.status = 'active'
          AND up.role IN ('coach', 'collaborator')
    )
);

CREATE POLICY "staff_read_template_sets"
ON public.template_set
FOR SELECT TO authenticated
USING (
    EXISTS (
        SELECT 1 FROM public.user_profile AS up
        WHERE up.auth_user_id = (SELECT auth.uid())
          AND up.status = 'active'
          AND up.role IN ('coach', 'collaborator')
    )
);

-- Operación privada: crear una plantilla completa.

CREATE SCHEMA IF NOT EXISTS private;

CREATE FUNCTION private.create_training_template(
    p_name TEXT,
    p_days JSONB
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_actor UUID := auth.uid();
    v_template_id UUID;
    v_day_id UUID;
    v_item_id UUID;
    v_exercise_id UUID;

    v_day JSONB;
    v_item JSONB;
    v_set JSONB;

    v_day_position INTEGER := 0;
    v_item_position INTEGER;
    v_set_number INTEGER;

    v_reps INTEGER;
    v_rir NUMERIC(3,1);
    v_rir_text TEXT;
BEGIN

    -- Solo la entrenadora activa puede crear plantillas.
    IF v_actor IS NULL OR NOT EXISTS (
        SELECT 1
        FROM public.user_profile
        WHERE auth_user_id = v_actor
          AND role = 'coach'
          AND status = 'active'
    ) THEN
        RAISE EXCEPTION 'Operación no autorizada';
    END IF;

    -- Validar nombre y estructura inicial.
    IF coalesce(length(btrim(p_name)), 0)
       NOT BETWEEN 1 AND 120 THEN
        RAISE EXCEPTION 'Nombre inválido';
    END IF;

    IF jsonb_typeof(p_days) IS DISTINCT FROM 'array' THEN
        RAISE EXCEPTION 'Los días deben formar una lista';
    END IF;

    IF jsonb_array_length(p_days) NOT BETWEEN 1 AND 7 THEN
        RAISE EXCEPTION 'Cantidad de días inválida';
    END IF;

    IF length(p_days::text) > 50000 THEN
        RAISE EXCEPTION 'Plantilla demasiado grande';
    END IF;

    -- Crear el encabezado.
    INSERT INTO public.routine_template (
        name,
        created_by_user_id
    )
    VALUES (
        btrim(p_name),
        v_actor
    )
    RETURNING id INTO v_template_id;

    -- Recorrer los días.
    FOR v_day IN
        SELECT value FROM jsonb_array_elements(p_days)
    LOOP
        v_day_position := v_day_position + 1;

        IF coalesce(length(btrim(v_day ->> 'label')), 0)
           NOT BETWEEN 1 AND 80 THEN
            RAISE EXCEPTION 'Etiqueta de día inválida';
        END IF;

        IF jsonb_typeof(v_day -> 'exercises')
           IS DISTINCT FROM 'array' THEN
            RAISE EXCEPTION 'Día sin lista de ejercicios';
        END IF;

        IF jsonb_array_length(v_day -> 'exercises')
           NOT BETWEEN 1 AND 12 THEN
            RAISE EXCEPTION 'Cantidad de ejercicios inválida';
        END IF;

        INSERT INTO public.template_day (
            template_id,
            position,
            label
        )
        VALUES (
            v_template_id,
            v_day_position,
            btrim(v_day ->> 'label')
        )
        RETURNING id INTO v_day_id;

        -- Recorrer los ejercicios de ese día.
        v_item_position := 0;

        FOR v_item IN
            SELECT value
            FROM jsonb_array_elements(v_day -> 'exercises')
        LOOP
            v_item_position := v_item_position + 1;

            v_exercise_id :=
                (v_item ->> 'exerciseId')::UUID;

            IF NOT EXISTS (
                SELECT 1 FROM public.exercise
                WHERE id = v_exercise_id
                  AND is_active = true
            ) THEN
                RAISE EXCEPTION 'Ejercicio no disponible';
            END IF;

            IF coalesce(
                length(btrim(v_item ->> 'tempo')), 0
            ) NOT BETWEEN 1 AND 80 THEN
                RAISE EXCEPTION 'Tempo inválido';
            END IF;

            IF jsonb_typeof(v_item -> 'sets')
               IS DISTINCT FROM 'array' THEN
                RAISE EXCEPTION 'Ejercicio sin series';
            END IF;

            IF jsonb_array_length(v_item -> 'sets')
               NOT BETWEEN 1 AND 12 THEN
                RAISE EXCEPTION 'Cantidad de series inválida';
            END IF;

            INSERT INTO public.template_exercise (
                template_day_id,
                exercise_id,
                position,
                tempo
            )
            VALUES (
                v_day_id,
                v_exercise_id,
                v_item_position,
                btrim(v_item ->> 'tempo')
            )
            RETURNING id INTO v_item_id;

            -- Recorrer las series del ejercicio.
            v_set_number := 0;

            FOR v_set IN
                SELECT value
                FROM jsonb_array_elements(v_item -> 'sets')
            LOOP
                v_set_number := v_set_number + 1;

                IF coalesce(v_set ->> 'reps', '')
                   !~ '^[0-9]{1,4}$' THEN
                    RAISE EXCEPTION 'Repeticiones inválidas';
                END IF;

                v_reps := (v_set ->> 'reps')::INTEGER;

                IF v_reps NOT BETWEEN 1 AND 1000 THEN
                    RAISE EXCEPTION 'Repeticiones fuera de rango';
                END IF;

                v_rir_text :=
                    nullif(btrim(v_set ->> 'rir'), '');

                v_rir := NULL;

                IF v_rir_text IS NOT NULL THEN
                    IF v_rir_text
                       !~ '^[0-9]{1,2}(\.[0-9])?$' THEN
                        RAISE EXCEPTION 'RIR inválido';
                    END IF;

                    v_rir := v_rir_text::NUMERIC;
                END IF;

                INSERT INTO public.template_set (
                    template_exercise_id,
                    set_number,
                    prescribed_reps,
                    rir
                )
                VALUES (
                    v_item_id,
                    v_set_number,
                    v_reps,
                    v_rir
                );
            END LOOP;
        END LOOP;
    END LOOP;

    RETURN v_template_id;
END;
$$;

-- Habilitar ejecución limitada de la función privada.
REVOKE ALL ON FUNCTION
private.create_training_template(TEXT, JSONB)
FROM PUBLIC, anon, authenticated;

GRANT USAGE ON SCHEMA private TO authenticated;

GRANT EXECUTE ON FUNCTION
private.create_training_template(TEXT, JSONB)
TO authenticated;

-- Punto de entrada público sin privilegios elevados.
CREATE FUNCTION public.create_training_template(
    p_name TEXT,
    p_days JSONB
)
RETURNS UUID
LANGUAGE sql
SECURITY INVOKER
SET search_path = ''
AS $$
    SELECT private.create_training_template(
        p_name,
        p_days
    );
$$;

REVOKE ALL ON FUNCTION
public.create_training_template(TEXT, JSONB)
FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION
public.create_training_template(TEXT, JSONB)
TO authenticated;