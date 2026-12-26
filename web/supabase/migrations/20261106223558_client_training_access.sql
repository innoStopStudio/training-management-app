
-- Identidad, rutina propia e inicio de entrenamiento.
-- Vincular la sesión de entrenamiento con el día de la versión de rutina correspondiente.

ALTER TABLE public.version_day
ADD CONSTRAINT version_day_id_version_unique
UNIQUE (id, routine_version_id);

ALTER TABLE public.training_session
ADD COLUMN version_day_id UUID NOT NULL;

ALTER TABLE public.training_session
ADD CONSTRAINT session_day_belongs_to_version
FOREIGN KEY (version_day_id, routine_version_id)
REFERENCES public.version_day(id, routine_version_id);

-- La tabla de sesiones ya tiene RLS activada.
GRANT SELECT ON public.training_session
TO authenticated;

-- Permitir que la alumna consulte unicamente sus propias sesiones.
-- La cuenta activa puede leer su propia ficha.

CREATE POLICY "client_read_own_profile"
ON public.client_profile
FOR SELECT TO authenticated
USING (
    account_id = (SELECT auth.uid())
    AND EXISTS (
        SELECT 1 FROM public.user_profile AS up
        WHERE up.auth_user_id = (SELECT auth.uid())
          AND up.role = 'client'
          AND up.status = 'active'
    )
);

-- Internal lookup; never grants access on its own and is not callable by API roles.
CREATE FUNCTION private.published_item_client_id(p_kind text, p_id uuid)
RETURNS uuid LANGUAGE sql STABLE SECURITY INVOKER SET search_path = '' AS $$
    SELECT cr.client_id FROM public.client_routine cr
    JOIN public.routine_version rv ON rv.routine_id = cr.id
    WHERE (p_kind = 'version' AND rv.id = p_id)
       OR (p_kind = 'day' AND EXISTS (
           SELECT 1 FROM public.version_day vd WHERE vd.id = p_id AND vd.routine_version_id = rv.id))
       OR (p_kind = 'exercise' AND EXISTS (
           SELECT 1 FROM public.version_exercise ve JOIN public.version_day vd ON vd.id = ve.version_day_id
           WHERE ve.id = p_id AND vd.routine_version_id = rv.id))
       OR (p_kind = 'set' AND EXISTS (
           SELECT 1 FROM public.version_set vs JOIN public.version_exercise ve ON ve.id = vs.version_exercise_id
           JOIN public.version_day vd ON vd.id = ve.version_day_id WHERE vs.id = p_id AND vd.routine_version_id = rv.id))
$$;
REVOKE ALL ON FUNCTION private.published_item_client_id(text,uuid) FROM PUBLIC, anon, authenticated;

-- Explicit ownership and active client role. Definer prevents recursive RLS
-- evaluation across the publication hierarchy without exposing any row.
CREATE FUNCTION private.client_owns_published_item(p_kind text, p_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
    SELECT EXISTS (
        SELECT 1 FROM public.client_profile cp
        JOIN public.user_profile up ON up.auth_user_id = cp.account_id
        WHERE cp.id = private.published_item_client_id(p_kind,p_id)
          AND cp.account_id = (SELECT auth.uid())
          AND up.role = 'client' AND up.status = 'active'
    )
$$;
REVOKE ALL ON FUNCTION private.client_owns_published_item(text,uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION private.client_owns_published_item(text,uuid) TO authenticated;

-- Solo puede consultar sus propias rutinas.
CREATE POLICY "client_read_own_routines"
ON public.client_routine
FOR SELECT TO authenticated
USING (
    EXISTS (
        SELECT 1
        FROM public.client_profile AS cp
        JOIN public.user_profile AS up ON up.auth_user_id = cp.account_id
        WHERE cp.id = client_routine.client_id
          AND cp.account_id = (SELECT auth.uid())
          AND up.role = 'client'
          AND up.status = 'active'
    )
);

-- Una versión es visible si su rutina es visible.
CREATE POLICY "client_read_own_versions"
ON public.routine_version FOR SELECT TO authenticated
USING (private.client_owns_published_item('version', id));

-- Un día es visible si su versión es visible.
CREATE POLICY "client_read_own_version_days"
ON public.version_day FOR SELECT TO authenticated
USING (private.client_owns_published_item('day', id));

-- Un ejercicio publicado es visible si su día es visible.

CREATE POLICY "client_read_own_version_exercises"
ON public.version_exercise FOR SELECT TO authenticated
USING (private.client_owns_published_item('exercise', id));

-- Las series heredan la visibilidad de su ejercicio.
CREATE POLICY "client_read_own_version_sets"
ON public.version_set FOR SELECT TO authenticated
USING (private.client_owns_published_item('set', id));

-- Cada alumna consulta sus propias sesiones.
CREATE POLICY "client_read_own_sessions"
ON public.training_session
FOR SELECT TO authenticated
USING (
    EXISTS (
        SELECT 1
        FROM public.client_profile AS cp
        JOIN public.user_profile AS up ON up.auth_user_id = cp.account_id
        WHERE cp.id = training_session.client_id
          AND cp.account_id = (SELECT auth.uid())
          AND up.role = 'client'
          AND up.status = 'active'
    )
);

-- Función de inicio de entrenamiento.
CREATE FUNCTION private.start_training_day(
    p_version_day_id UUID
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_actor UUID := auth.uid();
    v_client_id UUID;
    v_session_id UUID;
    v_version_id UUID;
BEGIN
    -- Obtener la ficha de la alumna autenticada.
    SELECT cp.id INTO v_client_id
    FROM public.client_profile AS cp
    JOIN public.user_profile AS up
      ON up.auth_user_id = cp.account_id
    WHERE cp.account_id = v_actor
      AND up.role = 'client'
      AND up.status = 'active';

    IF v_client_id IS NULL THEN
        RAISE EXCEPTION 'Alumna no autorizada';
    END IF;

    -- Mismo bloqueo que la función de publicación.
    -- Evita que publicar e iniciar se crucen.
    PERFORM 1
    FROM public.client_profile
    WHERE id = v_client_id
    FOR UPDATE;

    -- Si ya hay una sesión abierta, retomarla.
    SELECT id INTO v_session_id
    FROM public.training_session
    WHERE client_id = v_client_id
      AND status = 'open';

    IF v_session_id IS NOT NULL THEN
        RETURN v_session_id;
    END IF;

    -- Validar que el día corresponda a la versión vigente de la alumna.
    SELECT rv.id INTO v_version_id
    FROM public.version_day AS vd
    JOIN public.routine_version AS rv
      ON rv.id = vd.routine_version_id
    JOIN public.client_routine AS cr
      ON cr.id = rv.routine_id
    WHERE vd.id = p_version_day_id
      AND cr.client_id = v_client_id
      AND cr.is_current = true
      AND rv.valid_to IS NULL;

    IF v_version_id IS NULL THEN
        RAISE EXCEPTION 'Día no disponible';
    END IF;

    -- Crear la sesión y fijar su versión y día.
    INSERT INTO public.training_session (
        client_id,
        routine_version_id,
        version_day_id
    )
    VALUES (
        v_client_id,
        v_version_id,
        p_version_day_id
    )
    RETURNING id INTO v_session_id;

    RETURN v_session_id;
END;
$$;

REVOKE ALL ON FUNCTION
private.start_training_day(UUID)
FROM PUBLIC, anon, authenticated;

GRANT USAGE ON SCHEMA private TO authenticated;

GRANT EXECUTE ON FUNCTION
private.start_training_day(UUID)
TO authenticated;

CREATE FUNCTION public.start_training_day(
    p_version_day_id UUID
)
RETURNS UUID
LANGUAGE sql
SECURITY INVOKER
SET search_path = ''
AS $$
    SELECT private.start_training_day(p_version_day_id);
$$;

REVOKE ALL ON FUNCTION
public.start_training_day(UUID)
FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION
public.start_training_day(UUID)
TO authenticated;