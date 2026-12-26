
-- Guardar los resultados finales y cerrar definitivamente una sesión de entrenamiento.

CREATE FUNCTION private.finish_training_session(
    p_session_id UUID,
    p_entries JSONB,
    p_confirmed BOOLEAN
)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_total INTEGER;
    v_performed INTEGER;
    v_completion TEXT;
BEGIN
    -- La confirmación es obligatoria.
    IF p_confirmed IS DISTINCT FROM TRUE THEN
        RAISE EXCEPTION 'Cierre no confirmado';
    END IF;

    -- Guardar todas las series.
    -- Esta función ya verifica la identidad, las revisiones y que la sesión esté abierta.
    -- También bloquea la fila de la sesión.
    PERFORM private.save_training_results(
        p_session_id,
        p_entries
    );

    -- Contar las series pautadas y realizadas.
    SELECT
        count(*)::INTEGER,
        count(*) FILTER (
            WHERE sr.performed IS TRUE
        )::INTEGER
    INTO v_total, v_performed
    FROM public.session_exercise AS se
    JOIN public.version_set AS vs
      ON vs.version_exercise_id = se.version_exercise_id
    LEFT JOIN public.set_result AS sr
      ON sr.session_exercise_id = se.id
     AND sr.version_set_id = vs.id
    WHERE se.session_id = p_session_id;

    IF v_total = 0 THEN
        RAISE EXCEPTION 'Entrenamiento sin series';
    END IF;

    -- Determinar el resultado del cierre.
    IF v_performed = 0 THEN
        v_completion := 'no_exercises';
    ELSIF v_performed = v_total THEN
        v_completion := 'complete';
    ELSE
        v_completion := 'partial';
    END IF;

    -- Marcar los ejercicios sin ninguna serie realizada como: no realizados.
    UPDATE public.session_exercise AS se
    SET execution_status = 'not_performed'
    WHERE se.session_id = p_session_id
      AND NOT EXISTS (
          SELECT 1
          FROM public.set_result AS sr
          WHERE sr.session_exercise_id = se.id
            AND sr.performed = true
      );

    -- Cerrar definitivamente la sesión.
    UPDATE public.training_session
    SET status = 'closed',
        closed_at = clock_timestamp(),
        completion = v_completion
    WHERE id = p_session_id
      AND status = 'open';

    IF NOT FOUND THEN
        RAISE EXCEPTION 'La sesión ya está cerrada';
    END IF;

    RETURN v_completion;
END;
$$;

-- Restringir la ejecución.
REVOKE ALL ON FUNCTION
private.finish_training_session(UUID, JSONB, BOOLEAN)
FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION
private.finish_training_session(UUID, JSONB, BOOLEAN)
TO authenticated;

-- Punto de entrada para la aplicación.
CREATE FUNCTION public.finish_training_session(
    p_session_id UUID,
    p_entries JSONB,
    p_confirmed BOOLEAN
)
RETURNS TEXT
LANGUAGE sql
SECURITY INVOKER
SET search_path = ''
AS $$
    SELECT private.finish_training_session(
        p_session_id,
        p_entries,
        p_confirmed
    );
$$;

REVOKE ALL ON FUNCTION
public.finish_training_session(UUID, JSONB, BOOLEAN)
FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION
public.finish_training_session(UUID, JSONB, BOOLEAN)
TO authenticated;