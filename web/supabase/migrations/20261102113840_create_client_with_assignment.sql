
-- Crear ficha y asignar responsable en una sola operación.

-- Evitar altas directas que dejen fichas sin responsable.
REVOKE INSERT ON public.client_profile
FROM authenticated;

DROP POLICY IF EXISTS "coach_create_client_profiles"
ON public.client_profile;

CREATE FUNCTION public.create_client_with_assignment(
    p_first_name TEXT,
    p_last_name TEXT,
    p_email TEXT,
    p_date_of_birth DATE,
    p_nationality TEXT,
    p_residence_country TEXT,
    p_region TEXT,
    p_city TEXT,
    p_phone TEXT,
    p_height_cm NUMERIC,
    p_occupation TEXT
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_actor_id UUID;
    v_client_id UUID;
    v_email TEXT;
BEGIN
    -- Identidad de quien ejecuta la operación.
    v_actor_id := auth.uid();

    -- Solo la entrenadora puede registrar alumnas.
    IF v_actor_id IS NULL OR NOT EXISTS (
        SELECT 1
        FROM public.user_profile
        WHERE auth_user_id = v_actor_id
          AND role = 'coach'
          AND status = 'active'
    ) THEN
        RAISE EXCEPTION 'Operación no autorizada';
    END IF;

    -- Validar los campos obligatorios.
    IF NULLIF(btrim(p_first_name), '') IS NULL
       OR NULLIF(btrim(p_last_name), '') IS NULL
       OR NULLIF(btrim(p_nationality), '') IS NULL
       OR NULLIF(btrim(p_residence_country), '') IS NULL
       OR NULLIF(btrim(p_region), '') IS NULL
       OR NULLIF(btrim(p_city), '') IS NULL
       OR NULLIF(btrim(p_phone), '') IS NULL
       OR NULLIF(btrim(p_occupation), '') IS NULL
    THEN
        RAISE EXCEPTION 'Falta completar campos obligatorios';
    END IF;

    -- Normalizar y validar el correo.
    v_email := lower(btrim(p_email));

    IF v_email IS NULL
       OR v_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
    THEN
        RAISE EXCEPTION 'Correo inválido';
    END IF;

    -- Validar fecha y altura.
    IF p_date_of_birth IS NULL
       OR p_date_of_birth > CURRENT_DATE
       OR p_height_cm IS NULL
       OR p_height_cm <= 0
    THEN
        RAISE EXCEPTION 'Fecha o altura inválida';
    END IF;

    -- Crear la ficha.
    INSERT INTO public.client_profile (
        first_name,
        last_name,
        email_normalized,
        date_of_birth,
        nationality,
        residence_country,
        region,
        city,
        phone,
        height_cm,
        occupation
    )
    VALUES (
        btrim(p_first_name),
        btrim(p_last_name),
        v_email,
        p_date_of_birth,
        btrim(p_nationality),
        btrim(p_residence_country),
        btrim(p_region),
        btrim(p_city),
        btrim(p_phone),
        p_height_cm,
        btrim(p_occupation)
    )
    RETURNING id INTO v_client_id;

    -- Asignar inicialmente la alumna a la entrenadora.
    INSERT INTO public.responsibility_assignment (
        client_id,
        responsible_user_id,
        assigned_by_user_id
    )
    VALUES (
        v_client_id,
        v_actor_id,
        v_actor_id
    );

    -- Devolver el identificador de la ficha creada.
    RETURN v_client_id;
END;
$$;

-- La función no queda abierta al público.
REVOKE ALL ON FUNCTION
public.create_client_with_assignment(
    TEXT, TEXT, TEXT, DATE, TEXT, TEXT,
    TEXT, TEXT, TEXT, NUMERIC, TEXT
)
FROM PUBLIC, anon, authenticated;

-- Solo las cuentas autenticadas pueden invocarla.
-- Dentro de la función comprobamos el rol de la entrenadora.
GRANT EXECUTE ON FUNCTION
public.create_client_with_assignment(
    TEXT, TEXT, TEXT, DATE, TEXT, TEXT,
    TEXT, TEXT, TEXT, NUMERIC, TEXT
)
TO authenticated;