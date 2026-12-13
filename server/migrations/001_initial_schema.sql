CREATE TABLE IF NOT EXISTS public.bayotas_tsms_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_code text NOT NULL UNIQUE,
  customer_code text NOT NULL
    CHECK (customer_code ~ '^CLIENT-[0-9]{3,8}$'),
  garment_type text NOT NULL
    CHECK (garment_type IN ('Alteration', 'Dress', 'Shirt', 'Suit', 'Trousers', 'Uniform')),
  due_date date NOT NULL,
  status text NOT NULL DEFAULT 'received'
    CHECK (status IN ('received', 'in_progress', 'ready', 'collected')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS bayotas_tsms_orders_due_date_idx
  ON public.bayotas_tsms_orders (due_date);

CREATE INDEX IF NOT EXISTS bayotas_tsms_orders_status_created_idx
  ON public.bayotas_tsms_orders (status, created_at DESC);

CREATE TABLE IF NOT EXISTS public.bayotas_tsms_ai_notes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL
    REFERENCES public.bayotas_tsms_orders (id)
    ON DELETE CASCADE,
  checklist jsonb NOT NULL
    CHECK (jsonb_typeof(checklist) = 'array'),
  model text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS bayotas_tsms_ai_notes_order_created_idx
  ON public.bayotas_tsms_ai_notes (order_id, created_at DESC);

ALTER TABLE public.bayotas_tsms_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bayotas_tsms_ai_notes ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.bayotas_tsms_orders FROM anon, authenticated;
REVOKE ALL ON TABLE public.bayotas_tsms_ai_notes FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.bayotas_tsms_orders TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.bayotas_tsms_ai_notes TO service_role;
