CREATE TABLE IF NOT EXISTS public.nido_accounts (
  clerk_id text PRIMARY KEY,
  data jsonb NOT NULL,
  revision integer NOT NULL DEFAULT 1 CHECK (revision > 0),
  updated_at timestamptz NOT NULL DEFAULT now()
);
REVOKE ALL ON public.nido_accounts FROM PUBLIC;

-- El nombre es opcional. Una cuenta puede elegirlo antes de guardar su primer presupuesto.
CREATE TABLE IF NOT EXISTS public.nido_profiles (
  clerk_id text PRIMARY KEY,
  username text COLLATE "C" NOT NULL UNIQUE CHECK (username ~ '^[a-z0-9_]{3,24}$')
);
REVOKE ALL ON public.nido_profiles FROM PUBLIC;

-- La relación apunta a las cuentas aunque cambien sus nombres de usuario.
CREATE TABLE IF NOT EXISTS public.nido_goal_memberships (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id text NOT NULL REFERENCES public.nido_accounts(clerk_id) ON DELETE CASCADE
                     REFERENCES public.nido_profiles(clerk_id) ON DELETE CASCADE,
  goal_id text NOT NULL,
  guest_id text NOT NULL REFERENCES public.nido_profiles(clerk_id) ON DELETE CASCADE,
  currency text NOT NULL CHECK (currency ~ '^[A-Z]{3}$'),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','accepted')),
  saved numeric(16,2) NOT NULL DEFAULT 0 CHECK (saved >= 0),
  monthly numeric(16,2) NOT NULL DEFAULT 0 CHECK (monthly >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (owner_id <> guest_id),
  CHECK (status = 'accepted' OR (saved = 0 AND monthly = 0)),
  UNIQUE(owner_id,goal_id,guest_id)
);
REVOKE ALL ON public.nido_goal_memberships FROM PUBLIC;
CREATE INDEX IF NOT EXISTS nido_goal_memberships_guest_idx
  ON public.nido_goal_memberships (guest_id, created_at DESC);

-- La revocación se confirma junto con la nueva revisión de la cuenta. Volver a
-- crear una meta eliminada nunca reactiva las relaciones de su versión anterior.
CREATE OR REPLACE FUNCTION public.nido_prune_memberships()
RETURNS trigger LANGUAGE plpgsql SET search_path = pg_catalog AS $$
BEGIN
  DELETE FROM public.nido_goal_memberships AS m
  WHERE m.owner_id = NEW.clerk_id AND NOT EXISTS (
    SELECT 1 FROM jsonb_array_elements(NEW.data->'plans') AS g
    WHERE g->>'id' = m.goal_id
      AND g->'plan'->>'currency' = m.currency
      AND g->'plan'->>'initialReady' IS DISTINCT FROM 'true'
  );
  RETURN NEW;
END
$$;
REVOKE ALL ON FUNCTION public.nido_prune_memberships() FROM PUBLIC;
CREATE OR REPLACE TRIGGER nido_prune_memberships
  AFTER UPDATE OF data ON public.nido_accounts
  FOR EACH ROW WHEN ((OLD.data->'plans') IS DISTINCT FROM (NEW.data->'plans'))
  EXECUTE FUNCTION public.nido_prune_memberships();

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
