-- Una conexión puede existir antes del primer guardado del presupuesto.
-- NULL conserva solo la identidad para pedir permiso de nuevo si Google lo retira.
CREATE TABLE IF NOT EXISTS public.nido_calendar_connections (
  clerk_id text NOT NULL,
  subject text NOT NULL,
  email text NOT NULL,
  refresh_ciphertext text,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (clerk_id, subject),
  UNIQUE (clerk_id, email)
);
REVOKE ALL ON public.nido_calendar_connections FROM PUBLIC;
