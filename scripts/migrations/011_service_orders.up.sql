CREATE TABLE madevi_service_orders (
  id uuid PRIMARY KEY,
  customer_id text NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  brief text NOT NULL CHECK (length(brief) BETWEEN 20 AND 4000),
  status text NOT NULL DEFAULT 'received' CHECK (status IN ('received','analysis','drafting','client_review','delivered')),
  version integer NOT NULL DEFAULT 1 CHECK (version > 0),
  quote_scope text CHECK (length(quote_scope) BETWEEN 20 AND 2000),
  quote_amount integer CHECK (quote_amount BETWEEN 1000 AND 1000000000),
  quote_accepted boolean NOT NULL DEFAULT false CHECK (NOT quote_accepted OR quote_amount IS NOT NULL),
  draft_approved boolean NOT NULL DEFAULT false,
  access_revoked boolean NOT NULL DEFAULT false,
  delivery_expires_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((quote_scope IS NULL) = (quote_amount IS NULL)),
  CHECK ((status='delivered') = (delivery_expires_at IS NOT NULL))
);
CREATE INDEX madevi_service_orders_customer_idx ON madevi_service_orders(customer_id,created_at DESC,id);
CREATE TABLE madevi_service_order_files (
  order_id uuid NOT NULL REFERENCES madevi_service_orders(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('draft','delivery')),
  data bytea NOT NULL CHECK (octet_length(data) BETWEEN 1 AND 2000000),
  PRIMARY KEY (order_id,kind)
);
CREATE TABLE madevi_service_order_events (
  order_id uuid NOT NULL REFERENCES madevi_service_orders(id) ON DELETE CASCADE,
  version integer NOT NULL CHECK (version > 0),
  action text NOT NULL,
  status text NOT NULL,
  note text,
  amount integer,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (order_id,version)
);
