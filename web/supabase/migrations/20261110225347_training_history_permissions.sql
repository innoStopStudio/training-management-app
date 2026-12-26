
-- Lectura de historial según identidad y asignación.
-- La escritura de resultados sigue restringida.

CREATE OR REPLACE FUNCTION private.can_read_client_history(
    p_client_id UUID
)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
    SELECT EXISTS (
        SELECT 1
        FROM public.user_profile AS up
        WHERE up.auth_user_id = auth.uid()
          AND up.status = 'active'
          AND (
              up.role = 'coach'

              OR (
                  up.role = 'client'
                  AND EXISTS (
                      SELECT 1
                      FROM public.client_profile AS cp
                      WHERE cp.id = p_client_id
                        AND cp.account_id = auth.uid()
                  )
              )

              OR (
                  up.role = 'collaborator'
                  AND EXISTS (
                      SELECT 1
                      FROM public.responsibility_assignment AS ra
                      WHERE ra.client_id = p_client_id
                        AND ra.responsible_user_id = auth.uid()
                        AND ra.starts_at <= now()
                        AND ra.ends_at IS NULL
                  )
              )
          )
    );
$$;

REVOKE ALL ON FUNCTION
private.can_read_client_history(UUID)
FROM PUBLIC, anon, authenticated;

GRANT USAGE ON SCHEMA private TO authenticated;

GRANT EXECUTE ON FUNCTION
private.can_read_client_history(UUID)
TO authenticated;

-- Permitir consultas sin habilitar escrituras directas.
GRANT SELECT ON
    public.client_profile,
    public.client_routine,
    public.routine_version,
    public.version_day,
    public.version_exercise,
    public.version_set,
    public.training_session,
    public.session_exercise,
    public.set_result
TO authenticated;

-- Fichas y rutinas autorizadas.
CREATE POLICY "history_read_client_profile"
ON public.client_profile
FOR SELECT TO authenticated
USING (
    private.can_read_client_history(id)
);

CREATE POLICY "history_read_client_routine"
ON public.client_routine
FOR SELECT TO authenticated
USING (
    private.can_read_client_history(client_id)
);

CREATE POLICY "history_read_versions"
ON public.routine_version
FOR SELECT TO authenticated
USING (
    EXISTS (
        SELECT 1
        FROM public.client_routine AS cr
        WHERE cr.id = routine_version.routine_id
          AND private.can_read_client_history(cr.client_id)
    )
);

-- The helper authorizes only the coach, the owning client, or the actively
-- assigned collaborator via private.can_read_client_history; no rows returned.
CREATE FUNCTION private.can_read_published_history(p_kind text, p_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
    SELECT private.can_read_client_history(private.published_item_client_id(p_kind,p_id))
$$;
REVOKE ALL ON FUNCTION private.can_read_published_history(text,uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION private.can_read_published_history(text,uuid) TO authenticated;

CREATE POLICY "history_read_version_days"
ON public.version_day FOR SELECT TO authenticated
USING (private.can_read_published_history('day',id));

CREATE POLICY "history_read_version_exercises"
ON public.version_exercise FOR SELECT TO authenticated
USING (private.can_read_published_history('exercise',id));

CREATE POLICY "history_read_version_sets"
ON public.version_set FOR SELECT TO authenticated
USING (private.can_read_published_history('set',id));

-- Sesiones cerradas consultables por personas autorizadas.
CREATE POLICY "history_read_sessions"
ON public.training_session
FOR SELECT TO authenticated
USING (
    status = 'closed'
    AND private.can_read_client_history(client_id)
);

CREATE POLICY "history_read_session_exercises"
ON public.session_exercise
FOR SELECT TO authenticated
USING (
    EXISTS (
        SELECT 1
        FROM public.training_session AS ts
        WHERE ts.id = session_exercise.session_id
          AND ts.status = 'closed'
          AND private.can_read_client_history(ts.client_id)
    )
);

CREATE POLICY "history_read_set_results"
ON public.set_result
FOR SELECT TO authenticated
USING (
    EXISTS (
        SELECT 1
        FROM public.session_exercise AS se
        JOIN public.training_session AS ts
          ON ts.id = se.session_id
        WHERE se.id = set_result.session_exercise_id
          AND ts.status = 'closed'
          AND private.can_read_client_history(ts.client_id)
    )
);