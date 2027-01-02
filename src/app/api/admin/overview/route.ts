import { getAuthenticatedUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { err, ok } from "@/lib/api-response";

export async function GET() {
  const auth = await getAuthenticatedUser();
  if (!auth) {
    return err("UNAUTHORIZED", "Silakan login terlebih dahulu", 401);
  }
  if (auth.role !== "ADMIN") {
    return err("FORBIDDEN", "Akses khusus Admin", 403);
  }

  const admin = createAdminClient();

  const [
    { data: openDisputes },
    { data: failedPayouts },
    { data: reconciliationData },
    { data: blacklistedAccounts },
    { data: users },
  ] = await Promise.all([
    admin
      .from("disputes")
      .select("*, transactions(tx_code, title, item_amount, buyer_total, seller_net, status)")
      .eq("status", "OPEN")
      .order("created_at", { ascending: true }),
    admin
      .from("transactions")
      .select("id, tx_code, title, status, buyer_total, seller_net, payout_status, payout_error, completed_at, refunded_at")
      .in("status", ["COMPLETED", "REFUNDED"])
      .eq("payout_status", "FAILED")
      .order("updated_at", { ascending: false }),
    admin.rpc("get_ledger_reconciliation"),
    admin
      .from("blacklisted_accounts")
      .select("id, identifier_type, identifier_value, reason, created_at")
      .order("created_at", { ascending: false })
      .limit(50),
    admin
      .from("users")
      .select("id, email, full_name, role, is_banned, created_at")
      .order("created_at", { ascending: false })
      .limit(50),
  ]);

  const rec = (reconciliationData ?? {
    expectedEscrow: 0,
    ledgerEscrow: 0,
    variance: 0,
    unbalancedTransactions: 0,
  }) as {
    expectedEscrow: number;
    ledgerEscrow: number;
    variance: number;
    unbalancedTransactions: number;
  };

  return ok({
    openDisputes: openDisputes ?? [],
    failedPayouts: failedPayouts ?? [],
    blacklistedAccounts: blacklistedAccounts ?? [],
    users: users ?? [],
    reconciliation: {
      expectedEscrow: Number(rec.expectedEscrow ?? 0),
      ledgerEscrow: Number(rec.ledgerEscrow ?? 0),
      variance: Number(rec.variance ?? 0),
      unbalancedTransactions: Number(rec.unbalancedTransactions ?? 0),
    },
  });
}
