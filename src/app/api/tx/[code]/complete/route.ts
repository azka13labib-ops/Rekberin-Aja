import { NextRequest } from "next/server";
import { getAuthenticatedUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { err, ok, zodErr } from "@/lib/api-response";
import { checkRateLimit } from "@/lib/rate-limit";
import { processDisbursementAndRecord } from "@/lib/payout";
import { CompleteTxSchema } from "@/types/escrow";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ code: string }> }
) {
  const auth = await getAuthenticatedUser();
  if (!auth) {
    return err("UNAUTHORIZED", "Silakan login terlebih dahulu", 401);
  }

  const rl = await checkRateLimit(`tx:complete:${auth.userId}`, 10, 60);
  if (!rl.success) {
    return err("RATE_LIMITED", "Terlalu banyak permintaan", 429);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return err("VALIDATION_ERROR", "Body JSON tidak valid", 400);
  }

  const parsed = CompleteTxSchema.safeParse(body);
  if (!parsed.success) {
    return zodErr(parsed.error);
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
    return err("NOT_FOUND", "Room transaksi tidak ditemukan", 404);
  }

  if (tx.buyer_id !== auth.userId) {
    return err(
      "FORBIDDEN",
      "Hanya Pembeli yang dapat mengonfirmasi penyelesaian transaksi",
      403
    );
  }

  if (tx.status !== "DELIVERED") {
    return err(
      "COMPLETE_CONFLICT",
      "Transaksi sudah diselesaikan atau belum berada pada status DELIVERED",
      409
    );
  }

  const payoutRef = `PAYOUT-${txCode}-${parsed.data.idempotencyKey.slice(0, 8)}`;

  const { data: rpcData, error: rpcErr } = await admin.rpc(
    "complete_transaction_with_lock",
    {
      p_tx_id: tx.id,
      p_payout_ref: payoutRef,
      p_actor_note: `Pembeli mencentang 3 checklist keamanan dan menekan Done. Pencairan Rp${Number(tx.seller_net).toLocaleString("id-ID")} diproses.`,
    }
  );

  if (rpcErr) {
    if (rpcErr.message.includes("INVALID_STATE")) {
      return err(
        "COMPLETE_CONFLICT",
        "Transaksi sudah diselesaikan oleh proses lain",
        409
      );
    }
    return err("INTERNAL_ERROR", "Gagal menyelesaikan transaksi", 500);
  }

  const payoutResult = await processDisbursementAndRecord({
    transactionId: tx.id as string,
    txCode,
    payoutReferenceId: payoutRef,
    amount: Number(tx.seller_net),
    payoutAccountId: tx.seller_payout_account_id as string,
  });

  return ok({
    ...(rpcData as Record<string, unknown>),
    payout_status: payoutResult.success ? "SUCCEEDED" : "FAILED",
  });
}
