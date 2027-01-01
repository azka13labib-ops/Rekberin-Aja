-- Hardening: Revoke public/anon/authenticated EXECUTE on financial SECURITY DEFINER RPCs
-- Only service_role (server API routes) may execute these functions.

ALTER FUNCTION public.prevent_mutation() SET search_path = public;

REVOKE ALL ON FUNCTION public.mark_transaction_funded_with_lock(TEXT, BIGINT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mark_transaction_funded_with_lock(TEXT, BIGINT) TO service_role;

REVOKE ALL ON FUNCTION public.complete_transaction_with_lock(UUID, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.complete_transaction_with_lock(UUID, TEXT, TEXT) TO service_role;

REVOKE ALL ON FUNCTION public.refund_transaction_with_lock(UUID, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.refund_transaction_with_lock(UUID, TEXT, TEXT) TO service_role;
