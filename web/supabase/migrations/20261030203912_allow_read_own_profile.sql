
-- Permitir leer únicamente el perfil propio y activo

GRANT SELECT
ON TABLE public.user_profile
TO authenticated;

CREATE POLICY "read_own_active_profile"
ON public.user_profile
FOR SELECT
TO authenticated
USING (
    auth_user_id = (SELECT auth.uid())
    AND status = 'active'
);