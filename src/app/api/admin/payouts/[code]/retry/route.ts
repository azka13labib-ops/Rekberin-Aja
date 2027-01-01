import { NextRequest } from "next/server";
import { getAuthenticatedUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { err, ok } from "@/lib/api-response";
import { checkRateLimit } from "@/lib/rate-limit";
import { processDisbursementAndRecord } from "@/lib/payout";

export async function POST(
  _request: NextRequest,
  context: { params: Promise<{ code: string }> }
) {
  const auth = await getAuthenticatedUser();
  if (!auth) {
    return err("UNAUTHORIZED", "Silakan login terlebih dahulu", 401);
  }
  if (auth.role !== "ADMIN") {
    return err("FORBIDDEN", "Akses khusus Admin", 403);
  }

  const rl = await checkRateLimit(`admin:retry:${auth.userId}`, 10, 60);
  if (!rl.success) {
    return err("RATE_LIMITED", "Terlalu banyak permintaan", 429);
  }

  const { code } = await context.params;
  const txCode = code.toUpperCase();
  const admin = createAdminClient();

  const { data: tx, error } = await admin
    .from("transactions")
    .select("*")
    .eq("tx_code", txCode)
    .single();

  if (error || !tx) {
    return err("NOT_FOUND", "Transaksi tidak ditemukan", 404);
  }

  if (tx.status !== "COMPLETED" || tx.payout_status !== "FAILED") {
    return err(
      "INVALID_STATE",
      "Retry hanya berlaku untuk transaksi COMPLETED dengan payout_status FAILED",
      409
    );
  }

  const payoutRef =
    (tx.payout_reference_id as string | null) ?? `PAYOUT-RETRY-${txCode}-${Date.now()}`;

  await admin
    .from("transactions")
    .update({ payout_status: "PROCESSING", updated_at: new Date().toISOString() })
    .eq("id", tx.id);

  const res = await processDisbursementAndRecord({
    transactionId: tx.id as string,
    txCode,
    payoutReferenceId: payoutRef,
    amount: Number(tx.seller_net),
    payoutAccountId: tx.seller_payout_account_id as string,
  });

  return ok({
    tx_code: txCode,
    payout_status: res.success ? "SUCCEEDED" : "FAILED",
    errorMessage: res.errorMessage ?? null,
  });
}
