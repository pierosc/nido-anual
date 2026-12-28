CREATE TABLE IF NOT EXISTS public.nido_accounts (
  clerk_id text PRIMARY KEY,
  data jsonb NOT NULL,
  revision integer NOT NULL DEFAULT 1 CHECK (revision > 0),
  updated_at timestamptz NOT NULL DEFAULT now()
);
REVOKE ALL ON public.nido_accounts FROM PUBLIC;
