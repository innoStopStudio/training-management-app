
-- Biblioteca de ejercicios

-- RLS ya está activada desde initial_schema.sql.

-- Permisos técnicos.
GRANT SELECT, INSERT, UPDATE
ON public.exercise
TO authenticated;

-- Asegurar que las referencias demostrativas sean HTTP(S).
ALTER TABLE public.exercise
ADD CONSTRAINT exercise_demo_url_http
CHECK (
  demo_url IS NULL
  OR demo_url ~* '^https?://[^[:space:]/?#]+([/?#][^[:space:]]*)?$'
);

-- La entrenadora puede leer todos los ejercicios.
-- Colaboradoras solo los activos.
CREATE POLICY "exercise_read_staff"
ON public.exercise
FOR SELECT
TO authenticated
USING (
  EXISTS (
    SELECT 1
    FROM public.user_profile AS up
    WHERE up.auth_user_id = (SELECT auth.uid())
      AND up.status = 'active'
      AND (
        up.role = 'coach'
        OR (
          up.role = 'collaborator'
          AND exercise.is_active = true
        )
      )
  )
);

-- Solo la entrenadora puede crear ejercicios.
CREATE POLICY "exercise_insert_coach"
ON public.exercise
FOR INSERT
TO authenticated
WITH CHECK (
  EXISTS (
    SELECT 1
    FROM public.user_profile AS up
    WHERE up.auth_user_id = (SELECT auth.uid())
      AND up.role = 'coach'
      AND up.status = 'active'
  )
);

-- Solo la entrenadora puede modificar ejercicios.
CREATE POLICY "exercise_update_coach"
ON public.exercise
FOR UPDATE
TO authenticated
USING (
  EXISTS (
    SELECT 1
    FROM public.user_profile AS up
    WHERE up.auth_user_id = (SELECT auth.uid())
      AND up.role = 'coach'
      AND up.status = 'active'
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1
    FROM public.user_profile AS up
    WHERE up.auth_user_id = (SELECT auth.uid())
      AND up.role = 'coach'
      AND up.status = 'active'
  )
);