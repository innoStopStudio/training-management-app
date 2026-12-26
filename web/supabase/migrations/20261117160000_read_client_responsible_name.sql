-- Expone solo el nombre de la responsable vigente de una alumna.
-- La implementación es privada y no amplía las políticas de las tablas.

CREATE FUNCTION private.get_client_responsible_name(p_client_id uuid)
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT COALESCE(
    NULLIF(pg_catalog.btrim(responsible.display_name), ''),
    CASE WHEN responsible.role = 'coach' THEN 'Entrenadora'
         ELSE 'Responsable sin nombre registrado' END
  )
  FROM public.responsibility_assignment AS assignment
  LEFT JOIN public.user_profile AS responsible
    ON responsible.auth_user_id = assignment.responsible_user_id
  WHERE assignment.client_id = p_client_id
    AND assignment.ends_at IS NULL
    AND EXISTS (
      SELECT 1
      FROM public.user_profile AS actor
      WHERE actor.auth_user_id = (SELECT auth.uid())
        AND actor.role = 'coach'
        AND actor.status = 'active'
    )
  ORDER BY assignment.starts_at DESC, assignment.id DESC
  LIMIT 1;
$$;

REVOKE ALL ON FUNCTION private.get_client_responsible_name(uuid)
FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION private.get_client_responsible_name(uuid) TO authenticated;

CREATE FUNCTION public.get_client_responsible_name(p_client_id uuid)
RETURNS text
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $$
  SELECT private.get_client_responsible_name(p_client_id);
$$;

REVOKE ALL ON FUNCTION public.get_client_responsible_name(uuid)
FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_client_responsible_name(uuid) TO authenticated;
