-- Hito 3: impedir que una cuenta deshabilitada siga utilizando
-- permisos RLS permisivos anteriores.
-- No modifica, ni concede, los accesos de cada rol o asignación.
-- Requiere private y public.user_profile ya existentes.

CREATE OR REPLACE FUNCTION private.current_actor_is_active()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_profile AS up
    WHERE up.auth_user_id = (SELECT auth.uid())
      AND up.status = 'active'
      AND up.role IN ('coach', 'collaborator', 'client')
  );
$$;

REVOKE ALL ON FUNCTION private.current_actor_is_active()
FROM PUBLIC, anon, authenticated;

-- No concedemos USAGE del esquema privado al rol anon.
GRANT USAGE ON SCHEMA private TO authenticated;
GRANT EXECUTE ON FUNCTION private.current_actor_is_active()
TO authenticated;

DO $$
DECLARE
  v_table TEXT;
  v_regclass REGCLASS;
  v_rls BOOLEAN;
BEGIN
  FOREACH v_table IN ARRAY ARRAY[
    'user_profile',
    'client_profile',
    'client_health_summary',
    'responsibility_assignment',
    'exercise',
    'routine_template',
    'template_day',
    'template_exercise',
    'template_set',
    'client_routine',
    'routine_draft',
    'draft_day',
    'draft_exercise',
    'draft_set',
    'routine_version',
    'version_day',
    'version_exercise',
    'version_set',
    'training_session',
    'session_exercise',
    'set_result'
  ]
  LOOP
    v_regclass := to_regclass(format('public.%I', v_table));

    -- Algunas tablas previstas en diseño pueden no haberse creado aún.
    IF v_regclass IS NULL THEN
      RAISE NOTICE 'Tabla no presente (revisar alcance): public.%', v_table;
      CONTINUE;
    END IF;

    SELECT c.relrowsecurity INTO v_rls
    FROM pg_catalog.pg_class AS c WHERE c.oid = v_regclass;

    IF NOT v_rls THEN
      RAISE EXCEPTION
        'RLS no está activado en public.%. Revisar antes de continuar.', v_table;
    END IF;

    EXECUTE format(
      'DROP POLICY IF EXISTS %I ON public.%I',
      'require_active_actor', v_table
    );

    -- AND lógico con TODAS las políticas permisivas existentes.
    -- No crea permisos donde antes no existía una política permisiva.
    EXECUTE format(
      'CREATE POLICY %I ON public.%I AS RESTRICTIVE FOR ALL TO authenticated '
      || 'USING ((SELECT private.current_actor_is_active())) '
      || 'WITH CHECK ((SELECT private.current_actor_is_active()))',
      'require_active_actor', v_table
    );
  END LOOP;
END;
$$;
