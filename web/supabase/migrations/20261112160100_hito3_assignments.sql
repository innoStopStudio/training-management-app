-- Reasignación atómica y opciones de responsables.
-- Las políticas RLS existentes siguen determinando qué puede leer cada rol.

CREATE FUNCTION private.reassign_client_responsible(
  p_client_id uuid,
  p_responsible_user_id uuid
)
RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_current_id uuid;
  v_current_user uuid;
  v_new_id uuid;
  v_time timestamptz := clock_timestamp();
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.user_profile up
    WHERE up.auth_user_id = auth.uid()
      AND up.role = 'coach' AND up.status = 'active'
  ) THEN
    RAISE EXCEPTION 'Solo la entrenadora puede reasignar alumnas';
  END IF;

  PERFORM 1 FROM public.client_profile cp WHERE cp.id = p_client_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Alumna no encontrada'; END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.user_profile up
    WHERE up.auth_user_id = p_responsible_user_id
      AND up.status = 'active'
      AND up.role IN ('coach', 'collaborator')
  ) THEN
    RAISE EXCEPTION 'Responsable no válida o deshabilitada';
  END IF;

  SELECT ra.id, ra.responsible_user_id
    INTO v_current_id, v_current_user
  FROM public.responsibility_assignment ra
  WHERE ra.client_id = p_client_id AND ra.ends_at IS NULL
  FOR UPDATE;

  IF v_current_user = p_responsible_user_id THEN
    RETURN v_current_id;
  END IF;

  UPDATE public.responsibility_assignment
  SET ends_at = v_time
  WHERE client_id = p_client_id AND ends_at IS NULL;

  INSERT INTO public.responsibility_assignment (
    client_id, responsible_user_id, assigned_by_user_id, starts_at, ends_at
  ) VALUES (
    p_client_id, p_responsible_user_id, auth.uid(), v_time, NULL
  ) RETURNING id INTO v_new_id;

  RETURN v_new_id;
END;
$$;

REVOKE ALL ON FUNCTION private.reassign_client_responsible(uuid, uuid)
FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION private.reassign_client_responsible(uuid, uuid) TO authenticated;

CREATE FUNCTION public.reassign_client_responsible(
  p_client_id uuid, p_responsible_user_id uuid
)
RETURNS uuid
LANGUAGE sql SECURITY INVOKER SET search_path = ''
AS $$
  SELECT private.reassign_client_responsible(p_client_id, p_responsible_user_id);
$$;
REVOKE ALL ON FUNCTION public.reassign_client_responsible(uuid, uuid)
FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reassign_client_responsible(uuid, uuid) TO authenticated;

CREATE FUNCTION private.list_active_responsibles()
RETURNS TABLE (user_id uuid, responsible_name text, role_name text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT up.auth_user_id,
         coalesce(up.display_name, 'Entrenadora'),
         up.role
  FROM public.user_profile up
  WHERE up.status = 'active'
    AND up.role IN ('coach', 'collaborator')
    AND EXISTS (
      SELECT 1 FROM public.user_profile actor
      WHERE actor.auth_user_id = auth.uid()
        AND actor.role = 'coach' AND actor.status = 'active'
    )
  ORDER BY up.role, up.display_name;
$$;
REVOKE ALL ON FUNCTION private.list_active_responsibles()
FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION private.list_active_responsibles() TO authenticated;

CREATE FUNCTION public.list_active_responsibles()
RETURNS TABLE (user_id uuid, responsible_name text, role_name text)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = ''
AS $$ SELECT * FROM private.list_active_responsibles(); $$;
REVOKE ALL ON FUNCTION public.list_active_responsibles()
FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.list_active_responsibles() TO authenticated;


-- Permitir consultar las asignaciones autorizadas.
-- No habilita INSERT, UPDATE ni DELETE.

GRANT SELECT
ON public.responsibility_assignment
TO authenticated;

CREATE POLICY "read_authorized_responsibility_assignments"
ON public.responsibility_assignment
FOR SELECT
TO authenticated
USING (
    EXISTS (
        SELECT 1
        FROM public.user_profile AS up
        WHERE up.auth_user_id = (SELECT auth.uid())
          AND up.status = 'active'
          AND (
              -- La entrenadora consulta las asignaciones.
              up.role = 'coach'

              OR

              -- La colaboradora consulta solamente
              -- sus propias asignaciones vigentes.
              (
                  up.role = 'collaborator'
                  AND responsible_user_id = (SELECT auth.uid())
                  AND ends_at IS NULL
              )
          )
    )
);