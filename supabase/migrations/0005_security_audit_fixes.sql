-- Rekberin Security Audit Fixes (0005)
-- 1. Prevent privilege escalation on public.users (drop users_update_own + trigger guard)
-- 2. Close public/authenticated direct access to storage.objects ('evidence' bucket)
-- 3. Restrict payout_accounts & transaction_messages direct RLS mutations
-- 4. Atomic open_dispute_with_lock RPC & SQL get_ledger_reconciliation RPC
-- 5. Revoke anon/public EXECUTE on SECURITY DEFINER helper functions

-- 1. Users: block direct client updates & protect role / is_banned
DROP POLICY IF EXISTS "users_update_own" ON public.users;

CREATE OR REPLACE FUNCTION public.prevent_user_privilege_escalation()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NOT NULL THEN
    IF NEW.role IS DISTINCT FROM OLD.role OR NEW.is_banned IS DISTINCT FROM OLD.is_banned THEN
      RAISE EXCEPTION 'FORBIDDEN: cannot modify role or ban status';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_users_privilege_guard ON public.users;
CREATE TRIGGER trg_users_privilege_guard
  BEFORE UPDATE ON public.users
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_user_privilege_escalation();

-- 2. Storage ('evidence' bucket): all uploads and signed URLs go through server APIs
DROP POLICY IF EXISTS "evidence_upload_authenticated" ON storage.objects;
DROP POLICY IF EXISTS "evidence_read_authenticated" ON storage.objects;

-- 3. payout_accounts: read-only via RLS; all mutations via server API (blacklist & audit enforced)
DROP POLICY IF EXISTS "payout_accounts_owner_all" ON public.payout_accounts;
DROP POLICY IF EXISTS "payout_accounts_select_own" ON public.payout_accounts;
CREATE POLICY "payout_accounts_select_own" ON public.payout_accounts
  FOR SELECT USING (auth.uid() = user_id);

-- 4. transaction_messages: read-only via RLS; all inserts via server API (is_banned, rate-limit, attachment validation)
DROP POLICY IF EXISTS "messages_insert_party" ON public.transaction_messages;

-- 5. Atomic Dispute Opening RPC (SELECT ... FOR UPDATE)
CREATE OR REPLACE FUNCTION public.open_dispute_with_lock(
  p_tx_id UUID,
  p_opened_by UUID,
  p_reason TEXT,
  p_buyer_refund_account_id UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_tx public.transactions%ROWTYPE;
  v_dispute public.disputes%ROWTYPE;
  v_opener_role TEXT;
BEGIN
  SELECT * INTO v_tx
  FROM public.transactions
  WHERE id = p_tx_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'TX_NOT_FOUND';
  END IF;

  IF v_tx.seller_id <> p_opened_by AND v_tx.buyer_id <> p_opened_by THEN
    RAISE EXCEPTION 'FORBIDDEN';
  END IF;

  IF v_tx.status NOT IN ('FUNDED', 'DELIVERED') THEN
    RAISE EXCEPTION 'INVALID_STATE: %', v_tx.status;
  END IF;

  UPDATE public.transactions
  SET status = 'DISPUTED',
      auto_release_at = NULL,
      buyer_refund_account_id = COALESCE(v_tx.buyer_refund_account_id, p_buyer_refund_account_id),
      updated_at = NOW()
  WHERE id = v_tx.id
  RETURNING * INTO v_tx;

  INSERT INTO public.disputes (transaction_id, opened_by, reason, status)
  VALUES (v_tx.id, p_opened_by, p_reason, 'OPEN')
  RETURNING * INTO v_dispute;

  v_opener_role := CASE WHEN v_tx.seller_id = p_opened_by THEN 'Penjual' ELSE 'Pembeli' END;

  INSERT INTO public.transaction_messages (transaction_id, sender_id, message, is_system_log)
  VALUES (
    v_tx.id,
    NULL,
    'SENGKETA DIBUKA oleh ' || v_opener_role || ': "' || p_reason || '". Timer auto-release dibekukan menunggu mediasi Admin.',
    TRUE
  );

  RETURN jsonb_build_object(
    'transaction', to_jsonb(v_tx),
    'dispute', to_jsonb(v_dispute),
    'opener_role', v_opener_role
  );
END;
$$;

REVOKE ALL ON FUNCTION public.open_dispute_with_lock(UUID, UUID, TEXT, UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.open_dispute_with_lock(UUID, UUID, TEXT, UUID) TO service_role;

-- 6. SQL Ledger Reconciliation RPC (no 1000-row PostgREST truncation)
CREATE OR REPLACE FUNCTION public.get_ledger_reconciliation()
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_expected_escrow BIGINT;
  v_ledger_escrow BIGINT;
  v_unbalanced_count BIGINT;
BEGIN
  SELECT COALESCE(SUM(buyer_total), 0)::BIGINT
  INTO v_expected_escrow
  FROM public.transactions
  WHERE status IN ('FUNDED', 'DELIVERED', 'DISPUTED');

  SELECT COALESCE(
    SUM(CASE WHEN le.direction = 'CREDIT' THEN le.amount ELSE -le.amount END),
    0
  )::BIGINT
  INTO v_ledger_escrow
  FROM public.ledger_entries le
  JOIN public.ledger_accounts la ON la.id = le.ledger_account_id
  WHERE la.code = 'ESCROW_POOL';

  SELECT COUNT(*)::BIGINT
  INTO v_unbalanced_count
  FROM (
    SELECT transaction_id
    FROM public.ledger_entries
    GROUP BY transaction_id
    HAVING COALESCE(SUM(CASE WHEN direction = 'DEBIT' THEN amount ELSE -amount END), 0) <> 0
  ) unbalanced;

  RETURN jsonb_build_object(
    'expectedEscrow', v_expected_escrow,
    'ledgerEscrow', v_ledger_escrow,
    'variance', v_ledger_escrow - v_expected_escrow,
    'unbalancedTransactions', v_unbalanced_count
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_ledger_reconciliation() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_ledger_reconciliation() TO service_role;

-- 7. Revoke unnecessary EXECUTE on SECURITY DEFINER trigger/helper functions
REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.prevent_user_privilege_escalation() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.is_admin() FROM PUBLIC, anon;
