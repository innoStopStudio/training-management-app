
-- Reintentos idempotentes de guardado.
-- No modificamos set_result ni sus datos existentes.

CREATE TABLE private.training_save_receipt (
    session_id UUID NOT NULL
        REFERENCES public.training_session(id),
    request_id UUID NOT NULL,
    entries JSONB NOT NULL,
    revisions JSONB NOT NULL,
    saved_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (session_id, request_id)
);

REVOKE ALL ON private.training_save_receipt
FROM PUBLIC, anon, authenticated;

CREATE FUNCTION private.save_training_results_once(
    p_session_id UUID,
    p_request_id UUID,
    p_entries JSONB
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_status TEXT;
    v_previous_entries JSONB;
    v_previous_revisions JSONB;
    v_revisions JSONB;
BEGIN
    -- Identificar a la alumna y bloquear la sesión.
    SELECT ts.status INTO v_status
    FROM public.training_session AS ts
    JOIN public.client_profile AS cp
      ON cp.id = ts.client_id
    JOIN public.user_profile AS up
      ON up.auth_user_id = cp.account_id
    WHERE ts.id = p_session_id
      AND cp.account_id = auth.uid()
      AND up.role = 'client'
      AND up.status = 'active'
    FOR UPDATE OF ts;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Sesión no autorizada';
    END IF;

    -- Esta solicitud ya se había procesado?
    SELECT entries, revisions
    INTO v_previous_entries, v_previous_revisions
    FROM private.training_save_receipt
    WHERE session_id = p_session_id
      AND request_id = p_request_id;

    IF FOUND THEN
        IF v_previous_entries IS DISTINCT FROM p_entries THEN
            RAISE EXCEPTION
                'Identificador reutilizado con otros datos';
        END IF;

        -- Devolver la confirmación anterior,
        -- sin ejecutar nuevamente el guardado.
        RETURN v_previous_revisions;
    END IF;

    IF v_status <> 'open' THEN
        RAISE EXCEPTION 'Entrenamiento cerrado';
    END IF;

    -- Reutilizar todas las validaciones existentes.
    PERFORM private.save_training_results(
        p_session_id,
        p_entries
    );

    -- Recuperar las nuevas revisiones.
    SELECT COALESCE(
        jsonb_agg(
            jsonb_build_object(
                'setId', sr.version_set_id,
                'revision', sr.revision
            )
        ),
        '[]'::JSONB
    )
    INTO v_revisions
    FROM public.set_result AS sr
    JOIN public.session_exercise AS se
      ON se.id = sr.session_exercise_id
    WHERE se.session_id = p_session_id;

    -- Registrar la confirmación en la misma transacción.
    INSERT INTO private.training_save_receipt (
        session_id,
        request_id,
        entries,
        revisions
    )
    VALUES (
        p_session_id,
        p_request_id,
        p_entries,
        v_revisions
    );

    RETURN v_revisions;
END;
$$;

REVOKE ALL ON FUNCTION
private.save_training_results_once(UUID, UUID, JSONB)
FROM PUBLIC, anon, authenticated;

GRANT USAGE ON SCHEMA private TO authenticated;

GRANT EXECUTE ON FUNCTION
private.save_training_results_once(UUID, UUID, JSONB)
TO authenticated;

-- Punto de entrada accesible mediante Supabase RPC.
CREATE FUNCTION public.save_training_results_once(
    p_session_id UUID,
    p_request_id UUID,
    p_entries JSONB
)
RETURNS JSONB
LANGUAGE sql
SECURITY INVOKER
SET search_path = ''
AS $$
    SELECT private.save_training_results_once(
        p_session_id,
        p_request_id,
        p_entries
    );
$$;

REVOKE ALL ON FUNCTION
public.save_training_results_once(UUID, UUID, JSONB)
FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION
public.save_training_results_once(UUID, UUID, JSONB)
TO authenticated;