-- RekberFlow Initial Schema (PostgreSQL 15+ / Supabase)
-- Guardrails: BIGINT for all money, Double-Entry Ledger, Immutability Triggers, Atomic RPC Locks

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ============================================================================
-- 1. TABLES (8 Core Tables)
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.users (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT UNIQUE NOT NULL,
  full_name TEXT,
  phone TEXT UNIQUE,
  role TEXT NOT NULL DEFAULT 'USER' CHECK (role IN ('USER', 'ADMIN')),
  is_banned BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.payout_accounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  bank_code TEXT NOT NULL,
  account_number TEXT NOT NULL,
  account_holder TEXT NOT NULL,
  is_default BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, bank_code, account_number)
);

CREATE TABLE IF NOT EXISTS public.blacklisted_accounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  identifier_type TEXT NOT NULL CHECK (identifier_type IN ('BANK_ACCOUNT', 'PHONE', 'EMAIL')),
  identifier_value TEXT NOT NULL UNIQUE,
  reason TEXT NOT NULL,
  created_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tx_code TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  description TEXT,
  seller_id UUID NOT NULL REFERENCES public.users(id),
  buyer_id UUID REFERENCES public.users(id),
  seller_payout_account_id UUID NOT NULL REFERENCES public.payout_accounts(id),
  item_amount BIGINT NOT NULL CHECK (item_amount >= 50000 AND item_amount <= 100000000),
  admin_fee BIGINT NOT NULL CHECK (admin_fee >= 0),
  buyer_total BIGINT NOT NULL CHECK (buyer_total > 0),
  seller_net BIGINT NOT NULL CHECK (seller_net > 0),
  fee_bearer TEXT NOT NULL CHECK (fee_bearer IN ('BUYER', 'SELLER', 'SPLIT')),
  payout_mode TEXT NOT NULL DEFAULT 'INSTANT_ON_DONE' CHECK (payout_mode IN ('INSTANT_ON_DONE', 'HOLD_GARANSI')),
  hold_hours INT NOT NULL DEFAULT 0 CHECK (hold_hours IN (0, 6, 12, 24)),
  status TEXT NOT NULL DEFAULT 'PENDING_PAYMENT' CHECK (
    status IN ('PENDING_PAYMENT', 'FUNDED', 'DELIVERED', 'DISPUTED', 'COMPLETED', 'REFUNDED', 'CANCELLED')
  ),
  payout_status TEXT NOT NULL DEFAULT 'NOT_STARTED' CHECK (
    payout_status IN ('NOT_STARTED', 'PROCESSING', 'SUCCEEDED', 'FAILED')
  ),
  pg_reference_id TEXT UNIQUE,
  pg_payment_url TEXT,
  payout_reference_id TEXT UNIQUE,
  payout_error TEXT,
  expires_at TIMESTAMPTZ NOT NULL,
  funded_at TIMESTAMPTZ,
  delivered_at TIMESTAMPTZ,
  auto_release_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  refunded_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_distinct_parties CHECK (buyer_id IS NULL OR seller_id <> buyer_id),
  CONSTRAINT chk_escrow_invariant CHECK (buyer_total = seller_net + admin_fee)
);

CREATE TABLE IF NOT EXISTS public.ledger_accounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE CHECK (code IN ('PG_CLEARING', 'ESCROW_POOL', 'PLATFORM_FEE')),
  name TEXT NOT NULL,
  account_type TEXT NOT NULL CHECK (account_type IN ('ASSET', 'LIABILITY', 'REVENUE')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO public.ledger_accounts (code, name, account_type)
VALUES
  ('PG_CLEARING', 'Payment Gateway Clearing Account', 'ASSET'),
  ('ESCROW_POOL', 'Active Escrow Liability Pool', 'LIABILITY'),
  ('PLATFORM_FEE', 'Platform Fee Revenue', 'REVENUE')
ON CONFLICT (code) DO NOTHING;

CREATE TABLE IF NOT EXISTS public.ledger_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  transaction_id UUID NOT NULL REFERENCES public.transactions(id),
  ledger_account_id UUID NOT NULL REFERENCES public.ledger_accounts(id),
  direction TEXT NOT NULL CHECK (direction IN ('DEBIT', 'CREDIT')),
  amount BIGINT NOT NULL CHECK (amount > 0),
  idempotency_key TEXT NOT NULL UNIQUE,
  description TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.transaction_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  transaction_id UUID NOT NULL REFERENCES public.transactions(id),
  sender_id UUID REFERENCES public.users(id),
  message TEXT NOT NULL,
  attachment_url TEXT,
  attachment_name TEXT,
  is_system_log BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.disputes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  transaction_id UUID NOT NULL UNIQUE REFERENCES public.transactions(id),
  opened_by UUID NOT NULL REFERENCES public.users(id),
  reason TEXT NOT NULL CHECK (char_length(reason) >= 10),
  status TEXT NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'RESOLVED_RELEASE', 'RESOLVED_REFUND')),
  admin_notes TEXT,
  resolved_by UUID REFERENCES public.users(id),
  resolved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- 2. INDEXES & PARTIAL INDEXES
-- ============================================================================

CREATE INDEX IF NOT EXISTS idx_tx_code ON public.transactions (tx_code);
CREATE INDEX IF NOT EXISTS idx_tx_seller ON public.transactions (seller_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_tx_buyer ON public.transactions (buyer_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_tx_auto_release ON public.transactions (status, auto_release_at) WHERE status = 'DELIVERED';
CREATE INDEX IF NOT EXISTS idx_tx_expire ON public.transactions (status, expires_at) WHERE status = 'PENDING_PAYMENT';
CREATE INDEX IF NOT EXISTS idx_disputes_open ON public.disputes (status) WHERE status = 'OPEN';
CREATE INDEX IF NOT EXISTS idx_ledger_tx ON public.ledger_entries (transaction_id);
CREATE INDEX IF NOT EXISTS idx_messages_tx_created ON public.transaction_messages (transaction_id, created_at ASC);
CREATE INDEX IF NOT EXISTS idx_payout_user ON public.payout_accounts (user_id);

-- ============================================================================
-- 3. TRIGGERS (Auto-Profile & Immutability)
-- ============================================================================

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.users (id, email, full_name)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'full_name', split_part(NEW.email, '@', 1))
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user();

CREATE OR REPLACE FUNCTION public.prevent_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'append-only table: % cannot be updated or deleted', TG_TABLE_NAME;
END;
$$;

DROP TRIGGER IF EXISTS trg_ledger_immutable ON public.ledger_entries;
CREATE TRIGGER trg_ledger_immutable
  BEFORE UPDATE OR DELETE ON public.ledger_entries
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_mutation();

DROP TRIGGER IF EXISTS trg_messages_immutable ON public.transaction_messages;
CREATE TRIGGER trg_messages_immutable
  BEFORE UPDATE OR DELETE ON public.transaction_messages
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_mutation();

-- ============================================================================
-- 4. HELPER & ROW LEVEL SECURITY (RLS)
-- ============================================================================

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.users
    WHERE id = auth.uid() AND role = 'ADMIN'
  );
$$;

ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payout_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.blacklisted_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ledger_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ledger_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.transaction_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.disputes ENABLE ROW LEVEL SECURITY;

-- users policies
CREATE POLICY "users_select_own_or_admin" ON public.users
  FOR SELECT USING (auth.uid() = id OR public.is_admin());

CREATE POLICY "users_update_own" ON public.users
  FOR UPDATE USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id);

-- payout_accounts policies
CREATE POLICY "payout_accounts_owner_all" ON public.payout_accounts
  FOR ALL USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- transactions policies (party or admin only; mutations via Server API / RPC)
CREATE POLICY "transactions_select_party_or_admin" ON public.transactions
  FOR SELECT USING (
    auth.uid() = seller_id OR auth.uid() = buyer_id OR public.is_admin()
  );

-- transaction_messages policies (strictly party or admin, append-only)
CREATE POLICY "messages_select_party_or_admin" ON public.transaction_messages
  FOR SELECT USING (
    public.is_admin() OR EXISTS (
      SELECT 1 FROM public.transactions t
      WHERE t.id = transaction_id
        AND (t.seller_id = auth.uid() OR t.buyer_id = auth.uid())
    )
  );

CREATE POLICY "messages_insert_party" ON public.transaction_messages
  FOR INSERT WITH CHECK (
    is_system_log = FALSE
    AND sender_id = auth.uid()
    AND EXISTS (
      SELECT 1 FROM public.transactions t
      WHERE t.id = transaction_id
        AND (t.seller_id = auth.uid() OR t.buyer_id = auth.uid() OR public.is_admin())
        AND t.status IN ('FUNDED', 'DELIVERED', 'DISPUTED')
    )
  );

-- disputes policies
CREATE POLICY "disputes_select_party_or_admin" ON public.disputes
  FOR SELECT USING (
    public.is_admin() OR EXISTS (
      SELECT 1 FROM public.transactions t
      WHERE t.id = transaction_id
        AND (t.seller_id = auth.uid() OR t.buyer_id = auth.uid())
    )
  );

-- ============================================================================
-- 5. ATOMIC RPC FUNCTIONS (SELECT ... FOR UPDATE)
-- ============================================================================

CREATE OR REPLACE FUNCTION public.mark_transaction_funded_with_lock(
  p_pg_ref TEXT,
  p_paid_amount BIGINT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_tx public.transactions%ROWTYPE;
  v_pg_clearing_id UUID;
  v_escrow_pool_id UUID;
BEGIN
  SELECT * INTO v_tx
  FROM public.transactions
  WHERE pg_reference_id = p_pg_ref
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'TX_NOT_FOUND';
  END IF;

  -- Idempotency check: if already funded or beyond, return safely
  IF v_tx.status <> 'PENDING_PAYMENT' THEN
    RETURN jsonb_build_object(
      'ok', TRUE,
      'idempotent', TRUE,
      'status', v_tx.status,
      'tx_code', v_tx.tx_code,
      'transaction_id', v_tx.id
    );
  END IF;

  IF v_tx.buyer_total <> p_paid_amount THEN
    RAISE EXCEPTION 'AMOUNT_MISMATCH: expected %, got %', v_tx.buyer_total, p_paid_amount;
  END IF;

  SELECT id INTO v_pg_clearing_id FROM public.ledger_accounts WHERE code = 'PG_CLEARING';
  SELECT id INTO v_escrow_pool_id FROM public.ledger_accounts WHERE code = 'ESCROW_POOL';

  UPDATE public.transactions
  SET status = 'FUNDED',
      funded_at = NOW(),
      updated_at = NOW()
  WHERE id = v_tx.id;

  INSERT INTO public.ledger_entries (transaction_id, ledger_account_id, direction, amount, idempotency_key, description)
  VALUES
    (v_tx.id, v_pg_clearing_id, 'DEBIT', v_tx.buyer_total, 'funded:' || v_tx.tx_code || ':pg_in', 'Buyer payment received via PG'),
    (v_tx.id, v_escrow_pool_id, 'CREDIT', v_tx.buyer_total, 'funded:' || v_tx.tx_code || ':escrow_in', 'Escrow funds held')
  ON CONFLICT (idempotency_key) DO NOTHING;

  INSERT INTO public.transaction_messages (transaction_id, sender_id, message, is_system_log)
  VALUES (
    v_tx.id,
    NULL,
    'Pembayaran Rp' || v_tx.buyer_total || ' terverifikasi otomatis. Dana diamankan di Escrow.',
    TRUE
  );

  RETURN jsonb_build_object(
    'ok', TRUE,
    'idempotent', FALSE,
    'status', 'FUNDED',
    'tx_code', v_tx.tx_code,
    'transaction_id', v_tx.id
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.complete_transaction_with_lock(
  p_tx_id UUID,
  p_payout_ref TEXT,
  p_actor_note TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_tx public.transactions%ROWTYPE;
  v_escrow_pool_id UUID;
  v_pg_clearing_id UUID;
  v_platform_fee_id UUID;
BEGIN
  SELECT * INTO v_tx
  FROM public.transactions
  WHERE id = p_tx_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'TX_NOT_FOUND';
  END IF;

  IF v_tx.status NOT IN ('DELIVERED', 'DISPUTED') THEN
    RAISE EXCEPTION 'INVALID_STATE: %', v_tx.status;
  END IF;

  SELECT id INTO v_escrow_pool_id FROM public.ledger_accounts WHERE code = 'ESCROW_POOL';
  SELECT id INTO v_pg_clearing_id FROM public.ledger_accounts WHERE code = 'PG_CLEARING';
  SELECT id INTO v_platform_fee_id FROM public.ledger_accounts WHERE code = 'PLATFORM_FEE';

  UPDATE public.transactions
  SET status = 'COMPLETED',
      payout_status = 'PROCESSING',
      payout_reference_id = p_payout_ref,
      auto_release_at = NULL,
      completed_at = NOW(),
      updated_at = NOW()
  WHERE id = v_tx.id;

  -- Double-entry: DEBIT ESCROW_POOL (buyer_total) = CREDIT PG_CLEARING (seller_net) + CREDIT PLATFORM_FEE (admin_fee)
  INSERT INTO public.ledger_entries (transaction_id, ledger_account_id, direction, amount, idempotency_key, description)
  VALUES
    (v_tx.id, v_escrow_pool_id, 'DEBIT', v_tx.buyer_total, p_payout_ref || ':escrow_out', 'Release escrow pool'),
    (v_tx.id, v_pg_clearing_id, 'CREDIT', v_tx.seller_net, p_payout_ref || ':seller_out', 'Seller disbursement payout')
  ON CONFLICT (idempotency_key) DO NOTHING;

  IF v_tx.admin_fee > 0 THEN
    INSERT INTO public.ledger_entries (transaction_id, ledger_account_id, direction, amount, idempotency_key, description)
    VALUES
      (v_tx.id, v_platform_fee_id, 'CREDIT', v_tx.admin_fee, p_payout_ref || ':platform_fee', 'RekberFlow platform fee')
    ON CONFLICT (idempotency_key) DO NOTHING;
  END IF;

  INSERT INTO public.transaction_messages (transaction_id, sender_id, message, is_system_log)
  VALUES (
    v_tx.id,
    NULL,
    COALESCE(p_actor_note, 'Transaksi selesai. Dana Rp' || v_tx.seller_net || ' diteruskan ke rekening penjual.'),
    TRUE
  );

  RETURN jsonb_build_object(
    'ok', TRUE,
    'tx_code', v_tx.tx_code,
    'transaction_id', v_tx.id,
    'seller_net', v_tx.seller_net,
    'admin_fee', v_tx.admin_fee,
    'payout_reference_id', p_payout_ref
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.refund_transaction_with_lock(
  p_tx_id UUID,
  p_refund_ref TEXT,
  p_actor_note TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_tx public.transactions%ROWTYPE;
  v_escrow_pool_id UUID;
  v_pg_clearing_id UUID;
BEGIN
  SELECT * INTO v_tx
  FROM public.transactions
  WHERE id = p_tx_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'TX_NOT_FOUND';
  END IF;

  IF v_tx.status <> 'DISPUTED' THEN
    RAISE EXCEPTION 'INVALID_STATE: %', v_tx.status;
  END IF;

  SELECT id INTO v_escrow_pool_id FROM public.ledger_accounts WHERE code = 'ESCROW_POOL';
  SELECT id INTO v_pg_clearing_id FROM public.ledger_accounts WHERE code = 'PG_CLEARING';

  UPDATE public.transactions
  SET status = 'REFUNDED',
      payout_status = 'PROCESSING',
      payout_reference_id = p_refund_ref,
      auto_release_at = NULL,
      refunded_at = NOW(),
      updated_at = NOW()
  WHERE id = v_tx.id;

  INSERT INTO public.ledger_entries (transaction_id, ledger_account_id, direction, amount, idempotency_key, description)
  VALUES
    (v_tx.id, v_escrow_pool_id, 'DEBIT', v_tx.buyer_total, p_refund_ref || ':escrow_refund_out', 'Release escrow for buyer refund'),
    (v_tx.id, v_pg_clearing_id, 'CREDIT', v_tx.buyer_total, p_refund_ref || ':buyer_refund', 'Full refund to buyer')
  ON CONFLICT (idempotency_key) DO NOTHING;

  INSERT INTO public.transaction_messages (transaction_id, sender_id, message, is_system_log)
  VALUES (
    v_tx.id,
    NULL,
    COALESCE(p_actor_note, 'Dispute diputus Admin: Dana Rp' || v_tx.buyer_total || ' dikembalikan penuh kepada pembeli.'),
    TRUE
  );

  RETURN jsonb_build_object(
    'ok', TRUE,
    'tx_code', v_tx.tx_code,
    'transaction_id', v_tx.id,
    'buyer_total', v_tx.buyer_total,
    'payout_reference_id', p_refund_ref
  );
END;
$$;

-- ============================================================================
-- 6. STORAGE & REALTIME
-- ============================================================================

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'evidence',
  'evidence',
  FALSE,
  5242880,
  ARRAY['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
)
ON CONFLICT (id) DO NOTHING;

CREATE POLICY "evidence_upload_authenticated" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'evidence');

CREATE POLICY "evidence_read_authenticated" ON storage.objects
  FOR SELECT TO authenticated
  USING (bucket_id = 'evidence');

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'transaction_messages'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.transaction_messages;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'transactions'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.transactions;
  END IF;
END $$;
