-- Preserve the coach-only authorization in the private implementation.
-- Expose only an invoker wrapper, with the same RPC signature.
ALTER FUNCTION public.create_client_with_assignment(TEXT,TEXT,TEXT,DATE,TEXT,TEXT,TEXT,TEXT,TEXT,NUMERIC,TEXT)
SET SCHEMA private;

REVOKE ALL ON FUNCTION private.create_client_with_assignment(TEXT,TEXT,TEXT,DATE,TEXT,TEXT,TEXT,TEXT,TEXT,NUMERIC,TEXT)
FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION private.create_client_with_assignment(TEXT,TEXT,TEXT,DATE,TEXT,TEXT,TEXT,TEXT,TEXT,NUMERIC,TEXT)
TO authenticated;

CREATE FUNCTION public.create_client_with_assignment(
    p_first_name TEXT, p_last_name TEXT, p_email TEXT,
    p_date_of_birth DATE, p_nationality TEXT, p_residence_country TEXT,
    p_region TEXT, p_city TEXT, p_phone TEXT, p_height_cm NUMERIC, p_occupation TEXT
)
RETURNS UUID LANGUAGE sql SECURITY INVOKER SET search_path = '' AS $$
    SELECT private.create_client_with_assignment(
        p_first_name,p_last_name,p_email,p_date_of_birth,p_nationality,
        p_residence_country,p_region,p_city,p_phone,p_height_cm,p_occupation
    )
$$;
REVOKE ALL ON FUNCTION public.create_client_with_assignment(TEXT,TEXT,TEXT,DATE,TEXT,TEXT,TEXT,TEXT,TEXT,NUMERIC,TEXT)
FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_client_with_assignment(TEXT,TEXT,TEXT,DATE,TEXT,TEXT,TEXT,TEXT,TEXT,NUMERIC,TEXT)
TO authenticated;
