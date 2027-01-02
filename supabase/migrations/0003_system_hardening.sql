-- RekberFlow System Hardening Migration (0003)
-- 1. Add buyer_refund_account_id for real Buyer refund disbursements
-- 2. Harden mark_transaction_funded_with_lock: require buyer_id IS NOT NULL and expires_at > NOW()
-- 3. Harden complete_transaction_with_lock: enforce HOLD_GARANSI window unless Admin override

ALTER TABLE public.transactions
  ADD COLUMN IF NOT EXISTS buyer_refund_account_id UUID REFERENCES public.payout_accounts(id);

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

  -- Guard 1: Buyer must have joined the room before payment can fund escrow
  IF v_tx.buyer_id IS NULL THEN
    RAISE EXCEPTION 'BUYER_NOT_JOINED';
  END IF;

  -- Guard 2: Reject funding if room has already expired
  IF v_tx.expires_at <= NOW() THEN
    UPDATE public.transactions
    SET status = 'CANCELLED',
        updated_at = NOW()
    WHERE id = v_tx.id;

    INSERT INTO public.transaction_messages (transaction_id, sender_id, message, is_system_log)
    VALUES (
      v_tx.id,
      NULL,
      'Pembayaran ditolak karena room sudah melewati batas waktu 2 jam dan dibatalkan.',
      TRUE
    );

    RAISE EXCEPTION 'TX_EXPIRED';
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

REVOKE ALL ON FUNCTION public.mark_transaction_funded_with_lock(TEXT, BIGINT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mark_transaction_funded_with_lock(TEXT, BIGINT) TO service_role;
