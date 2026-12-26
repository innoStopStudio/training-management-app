
-- Permisos iniciales para fichas de alumnas

-- La tabla ya tiene RLS activada desde la migración inicial.

-- Habilitación de lectura y creación para cuentas autenticadas.
-- Las políticas determinarán quién puede hacerlo.

GRANT SELECT, INSERT
ON TABLE public.client_profile
TO authenticated;

-- Limitación a que solo el rol de entrenadora puede consultar fichas.

CREATE POLICY "coach_read_client_profiles"
ON public.client_profile
FOR SELECT
TO authenticated
USING (
    EXISTS (
        SELECT 1
        FROM public.user_profile
        WHERE auth_user_id = (SELECT auth.uid())
          AND role = 'coach'
          AND status = 'active'
    )
);

-- Solo la entrenadora puede crear fichas.
-- La cuenta se vinculará después mediante invitación.

CREATE POLICY "coach_create_client_profiles"
ON public.client_profile
FOR INSERT
TO authenticated
WITH CHECK (
    account_id IS NULL
    AND EXISTS (
        SELECT 1
        FROM public.user_profile
        WHERE auth_user_id = (SELECT auth.uid())
          AND role = 'coach'
          AND status = 'active'
    )
);