
-- Training Management App
-- Migración inicial: perfiles de acceso

CREATE TABLE public.user_profile (
    auth_user_id UUID PRIMARY KEY
        REFERENCES auth.users(id),

    role TEXT NOT NULL
        CHECK (role IN ('coach', 'collaborator', 'client')),

    display_name TEXT,

    status TEXT NOT NULL DEFAULT 'active'
        CHECK (status IN ('active', 'disabled')),

    preferred_load_unit TEXT NOT NULL DEFAULT 'kg'
        CHECK (preferred_load_unit IN ('kg', 'lb')),

    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),

    CONSTRAINT valid_display_name
        CHECK (
            role = 'client'
            OR (
                display_name IS NOT NULL
                AND length(trim(display_name)) > 0
            )
        )
);

-- Activar seguridad a nivel de filas
ALTER TABLE public.user_profile
ENABLE ROW LEVEL SECURITY;

-- No conceder acceso directo hasta definir las políticas
REVOKE ALL ON public.user_profile FROM anon, authenticated;




-- Ficha general de alumnas

CREATE TABLE public.client_profile (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    account_id UUID UNIQUE
        REFERENCES public.user_profile(auth_user_id),

    first_name TEXT NOT NULL,
    last_name TEXT NOT NULL,

email_normalized TEXT NOT NULL UNIQUE
    CHECK (
        length(email_normalized) > 0
        AND email_normalized = lower(trim(email_normalized))),

    date_of_birth DATE NOT NULL,
    nationality TEXT NOT NULL,
    residence_country TEXT NOT NULL,
    region TEXT NOT NULL,
    city TEXT NOT NULL,
    phone TEXT NOT NULL,

    height_cm NUMERIC(5,2) NOT NULL
        CHECK (height_cm > 0),

    occupation TEXT NOT NULL,

    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Activar seguridad por filas
ALTER TABLE public.client_profile
ENABLE ROW LEVEL SECURITY;

-- Restringir el acceso directo inicialmente
REVOKE ALL ON public.client_profile FROM anon, authenticated;





-- Historial de responsables de cada alumna

CREATE TABLE public.responsibility_assignment (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    client_id UUID NOT NULL
        REFERENCES public.client_profile(id),

    responsible_user_id UUID NOT NULL
        REFERENCES public.user_profile(auth_user_id),

    assigned_by_user_id UUID NOT NULL
        REFERENCES public.user_profile(auth_user_id),

    starts_at TIMESTAMPTZ NOT NULL DEFAULT now(),

    ends_at TIMESTAMPTZ,

    CONSTRAINT valid_assignment_period
        CHECK (ends_at IS NULL OR ends_at > starts_at)
);

-- Una sola asignación vigente por alumna
CREATE UNIQUE INDEX one_active_assignment_per_client
ON public.responsibility_assignment (client_id)
WHERE ends_at IS NULL;

-- Protección inicial
ALTER TABLE public.responsibility_assignment
ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.responsibility_assignment
FROM anon, authenticated;





-- Biblioteca de ejercicios

CREATE TABLE public.exercise (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    name TEXT NOT NULL
        CHECK (length(trim(name)) > 0),

    instructions TEXT NOT NULL
        CHECK (length(trim(instructions)) > 0),

    demo_url TEXT,

    is_active BOOLEAN NOT NULL DEFAULT true,

    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Índice inicial para consultas por nombre
CREATE INDEX idx_exercise_name
ON public.exercise (name);

-- Activar seguridad por filas
ALTER TABLE public.exercise
ENABLE ROW LEVEL SECURITY;

-- Restringir el acceso directo inicialmente
REVOKE ALL ON public.exercise
FROM anon, authenticated;