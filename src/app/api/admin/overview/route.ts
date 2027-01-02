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
    { data: activeTxs },
    { data: escrowAccount },
    { data: ledgerEntries },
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
    admin
      .from("transactions")
      .select("buyer_total")
      .in("status", ["FUNDED", "DELIVERED", "DISPUTED"]),
    admin
      .from("ledger_accounts")
      .select("id")
      .eq("code", "ESCROW_POOL")
      .single(),
    admin
      .from("ledger_entries")
      .select("transaction_id, ledger_account_id, direction, amount"),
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

  const expectedEscrow = (activeTxs ?? []).reduce(
    (sum, row) => sum + Number(row.buyer_total),
    0
  );

  let ledgerEscrow = 0;
  const txBalanceMap = new Map<string, number>();

  for (const entry of ledgerEntries ?? []) {
    const amt = Number(entry.amount);
    const txId = entry.transaction_id as string;
    const prev = txBalanceMap.get(txId) ?? 0;
    txBalanceMap.set(
      txId,
      entry.direction === "DEBIT" ? prev + amt : prev - amt
    );

    if (escrowAccount && entry.ledger_account_id === escrowAccount.id) {
      ledgerEscrow += entry.direction === "CREDIT" ? amt : -amt;
    }
  }

  let unbalancedTransactions = 0;
  for (const diff of txBalanceMap.values()) {
    if (diff !== 0) {
      unbalancedTransactions += 1;
    }
  }

  return ok({
    openDisputes: openDisputes ?? [],
    failedPayouts: failedPayouts ?? [],
    blacklistedAccounts: blacklistedAccounts ?? [],
    users: users ?? [],
    reconciliation: {
      expectedEscrow,
      ledgerEscrow,
      variance: ledgerEscrow - expectedEscrow,
      unbalancedTransactions,
    },
  });
}
