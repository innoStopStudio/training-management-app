-- Invitaciones de alumnas verificadas por correo.
-- Requiere: tablas public.user_profile, public.client_profile y esquema private.
-- No crear rol mediante metadatos controlados por el navegador.

CREATE TABLE private.client_invitation (
  client_id uuid NOT NULL REFERENCES public.client_profile(id),
  invited_auth_user_id uuid NOT NULL REFERENCES auth.users(id),
  invited_by_user_id uuid NOT NULL REFERENCES public.user_profile(auth_user_id),
  invited_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '48 hours'),
  accepted_at timestamptz,
  PRIMARY KEY (client_id, invited_auth_user_id)
);

REVOKE ALL ON private.client_invitation FROM PUBLIC, anon, authenticated;

CREATE FUNCTION private.record_client_invitation(
  p_client_id uuid,
  p_invited_auth_user_id uuid
)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_email text;
  v_client_email text;
  v_bound uuid;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.user_profile up
    WHERE up.auth_user_id = auth.uid()
      AND up.role = 'coach' AND up.status = 'active'
  ) THEN
    RAISE EXCEPTION 'Operación no autorizada';
  END IF;

  SELECT cp.email_normalized, cp.account_id
    INTO v_client_email, v_bound
  FROM public.client_profile cp
  WHERE cp.id = p_client_id
  FOR UPDATE;
  IF NOT FOUND OR v_bound IS NOT NULL THEN
    RAISE EXCEPTION 'Ficha inexistente o vinculada';
  END IF;

  SELECT lower(btrim(u.email)) INTO v_email
  FROM auth.users u WHERE u.id = p_invited_auth_user_id;
  IF v_email IS NULL OR v_email <> lower(btrim(v_client_email)) THEN
    RAISE EXCEPTION 'La invitación no coincide con la ficha';
  END IF;

  INSERT INTO private.client_invitation (
    client_id, invited_auth_user_id, invited_by_user_id
  ) VALUES (p_client_id, p_invited_auth_user_id, auth.uid())
  ON CONFLICT (client_id, invited_auth_user_id)
  DO UPDATE SET invited_by_user_id = EXCLUDED.invited_by_user_id,
                invited_at = now(),
                expires_at = now() + interval '48 hours',
                accepted_at = NULL;
END;
$$;

REVOKE ALL ON FUNCTION private.record_client_invitation(uuid, uuid)
FROM PUBLIC, anon, authenticated;
GRANT USAGE ON SCHEMA private TO authenticated;
GRANT EXECUTE ON FUNCTION private.record_client_invitation(uuid, uuid) TO authenticated;

CREATE FUNCTION public.record_client_invitation(
  p_client_id uuid,
  p_invited_auth_user_id uuid
)
RETURNS void
LANGUAGE sql SECURITY INVOKER SET search_path = ''
AS $$
  SELECT private.record_client_invitation(p_client_id, p_invited_auth_user_id);
$$;
REVOKE ALL ON FUNCTION public.record_client_invitation(uuid, uuid)
FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_client_invitation(uuid, uuid) TO authenticated;

CREATE FUNCTION private.activate_invited_client()
RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_email text;
  v_confirmed timestamptz;
  v_client_id uuid;
  v_bound uuid;
  v_role text;
  v_status text;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Sesión requerida';
  END IF;
  SELECT lower(btrim(u.email)), u.email_confirmed_at
    INTO v_email, v_confirmed
  FROM auth.users u WHERE u.id = v_uid;
  IF v_email IS NULL OR v_confirmed IS NULL THEN
    RAISE EXCEPTION 'Correo no confirmado';
  END IF;

  SELECT cp.id, cp.account_id INTO v_client_id, v_bound
  FROM public.client_profile cp
  WHERE cp.email_normalized = v_email
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'No existe una ficha para este correo';
  END IF;
  IF v_bound IS NOT NULL AND v_bound <> v_uid THEN
    RAISE EXCEPTION 'Ficha vinculada a otra identidad';
  END IF;

  -- Es idempotente solo si esta misma identidad ya estaba vinculada.
  IF v_bound IS NULL AND NOT EXISTS (
    SELECT 1 FROM private.client_invitation ci
    WHERE ci.client_id = v_client_id
      AND ci.invited_auth_user_id = v_uid
      AND ci.expires_at >= now()
      AND ci.accepted_at IS NULL
  ) THEN
    RAISE EXCEPTION 'No hay una invitación vigente para esta cuenta';
  END IF;

  SELECT up.role, up.status INTO v_role, v_status
  FROM public.user_profile up WHERE up.auth_user_id = v_uid FOR UPDATE;
  IF FOUND THEN
    IF v_role <> 'client' OR v_status <> 'active' THEN
      RAISE EXCEPTION 'El rol o estado de la cuenta no permite la activación';
    END IF;
  ELSE
    INSERT INTO public.user_profile (
      auth_user_id, role, status, preferred_load_unit
    ) VALUES (v_uid, 'client', 'active', 'kg');
  END IF;

  IF v_bound IS NULL THEN
    UPDATE public.client_profile
    SET account_id = v_uid
    WHERE id = v_client_id;
  END IF;

  UPDATE private.client_invitation
  SET accepted_at = COALESCE(accepted_at, now())
  WHERE client_id = v_client_id AND invited_auth_user_id = v_uid;

  RETURN v_client_id;
END;
$$;

REVOKE ALL ON FUNCTION private.activate_invited_client()
FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION private.activate_invited_client() TO authenticated;

CREATE FUNCTION public.activate_invited_client()
RETURNS uuid
LANGUAGE sql SECURITY INVOKER SET search_path = ''
AS $$ SELECT private.activate_invited_client(); $$;
REVOKE ALL ON FUNCTION public.activate_invited_client()
FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.activate_invited_client() TO authenticated;
