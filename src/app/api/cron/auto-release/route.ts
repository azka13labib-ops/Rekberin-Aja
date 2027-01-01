import crypto from "crypto";
import { NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { err, ok } from "@/lib/api-response";
import { processDisbursementAndRecord } from "@/lib/payout";

export async function GET(request: NextRequest) {
  const cronSecret = process.env.CRON_SECRET?.trim();
  const authHeader = request.headers.get("authorization") ?? "";

  if (!cronSecret || !authHeader.startsWith("Bearer ")) {
    return err("UNAUTHORIZED", "Token cron tidak valid", 401);
  }

  const provided = authHeader.slice("Bearer ".length).trim();
  const expectedBuf = Buffer.from(cronSecret, "utf8");
  const providedBuf = Buffer.from(provided, "utf8");

  if (
    expectedBuf.length !== providedBuf.length ||
    !crypto.timingSafeEqual(expectedBuf, providedBuf)
  ) {
    return err("UNAUTHORIZED", "Token cron tidak cocok", 401);
  }

  const admin = createAdminClient();
  const nowIso = new Date().toISOString();

  // 1. Auto-Expire PENDING_PAYMENT yang melewati expires_at (2 jam)
  const { data: expiredTxs } = await admin
    .from("transactions")
    .update({ status: "CANCELLED", updated_at: nowIso })
    .eq("status", "PENDING_PAYMENT")
    .lt("expires_at", nowIso)
    .select("id, tx_code");

  if (expiredTxs && expiredTxs.length > 0) {
    await admin.from("transaction_messages").insert(
      expiredTxs.map((t) => ({
        transaction_id: t.id,
        sender_id: null,
        message: "Room transaksi kedaluwarsa otomatis karena melewati batas waktu pembayaran 2 jam.",
        is_system_log: true,
      }))
    );
  }

  // 2. Auto-Release DELIVERED yang melewati auto_release_at
  const { data: dueTxs } = await admin
    .from("transactions")
    .select("id, tx_code, seller_net, seller_payout_account_id")
    .eq("status", "DELIVERED")
    .not("auto_release_at", "is", null)
    .lte("auto_release_at", nowIso)
    .limit(50);

  const releasedCodes: string[] = [];

  for (const tx of dueTxs ?? []) {
    const payoutRef = `PAYOUT-AUTO-${tx.tx_code}-${Date.now()}`;
    const { error: rpcErr } = await admin.rpc("complete_transaction_with_lock", {
      p_tx_id: tx.id,
      p_payout_ref: payoutRef,
      p_actor_note: `Auto-Release otomatis (batas waktu pengecekan berakhir). Dana Rp${Number(tx.seller_net).toLocaleString("id-ID")} dicairkan ke penjual.`,
    });

    if (!rpcErr) {
      releasedCodes.push(tx.tx_code as string);
      await processDisbursementAndRecord({
        transactionId: tx.id as string,
        txCode: tx.tx_code as string,
        payoutReferenceId: payoutRef,
        amount: Number(tx.seller_net),
        payoutAccountId: tx.seller_payout_account_id as string,
      });
    }
  }

  return ok({
    expiredCount: expiredTxs?.length ?? 0,
    autoReleasedCount: releasedCodes.length,
    releasedCodes,
  });
}
