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

  const isCompleted = tx.status === "COMPLETED";
  const isRefunded = tx.status === "REFUNDED";

  if ((!isCompleted && !isRefunded) || tx.payout_status !== "FAILED") {
    return err(
      "INVALID_STATE",
      "Retry hanya berlaku untuk transaksi COMPLETED atau REFUNDED dengan payout_status FAILED",
      409
    );
  }

  // Tentukan rekening tujuan & nominal berdasarkan status (Seller payout vs Buyer refund)
  let targetAccountId: string | null = isCompleted
    ? (tx.seller_payout_account_id as string)
    : (tx.buyer_refund_account_id as string | null);

  if (isRefunded && !targetAccountId && tx.buyer_id) {
    const { data: buyerAcc } = await admin
      .from("payout_accounts")
      .select("id")
      .eq("user_id", tx.buyer_id)
      .order("is_default", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    targetAccountId = (buyerAcc?.id as string | undefined) ?? null;
    if (targetAccountId) {
      await admin
        .from("transactions")
        .update({ buyer_refund_account_id: targetAccountId })
        .eq("id", tx.id);
    }
  }

  if (!targetAccountId) {
    return err(
      "INVALID_STATE",
      "Pihak penerima belum memiliki rekening pencairan yang terdaftar",
      409
    );
  }

  const payoutRef = `${isRefunded ? "REFUND" : "PAYOUT"}-RETRY-${txCode}-${Date.now()}`;
  const amount = isRefunded ? Number(tx.buyer_total) : Number(tx.seller_net);

  // Atomic claim guard: cegah double payout & catat payout_reference_id baru agar PG Idempotency-key segar
  const { data: claimed, error: claimErr } = await admin
    .from("transactions")
    .update({
      payout_status: "PROCESSING",
      payout_reference_id: payoutRef,
      updated_at: new Date().toISOString(),
    })
    .eq("id", tx.id)
    .eq("payout_status", "FAILED")
    .select("id")
    .maybeSingle();

  if (claimErr || !claimed) {
    return err(
      "COMPLETE_CONFLICT",
      "Retry pencairan sudah sedang diproses oleh permintaan lain",
      409
    );
  }

  const res = await processDisbursementAndRecord({
    transactionId: tx.id as string,
    txCode,
    payoutReferenceId: payoutRef,
    amount,
    payoutAccountId: targetAccountId,
  });

  return ok({
    tx_code: txCode,
    payout_status: res.success ? "SUCCEEDED" : "FAILED",
    errorMessage: res.errorMessage ?? null,
  });
}
