import { NextRequest } from "next/server";
import { getAuthenticatedUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { err, ok, zodErr } from "@/lib/api-response";
import { checkRateLimit } from "@/lib/rate-limit";
import { sendAdminAlert } from "@/lib/alerts";
import { notifyUsers } from "@/lib/notifications";
import { DisputeTxSchema } from "@/types/escrow";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ code: string }> }
) {
  const auth = await getAuthenticatedUser();
  if (!auth) {
    return err("UNAUTHORIZED", "Silakan login terlebih dahulu", 401);
  }
  if (auth.isBanned) {
    return err("FORBIDDEN", "Akun Anda diblokir oleh sistem", 403);
  }

  const rl = await checkRateLimit(`tx:dispute:${auth.userId}`, 5, 60);
  if (!rl.success) {
    return err("RATE_LIMITED", "Terlalu banyak permintaan komplain", 429);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return err("VALIDATION_ERROR", "Body JSON tidak valid", 400);
  }

  const parsed = DisputeTxSchema.safeParse(body);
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

  const isParty = tx.seller_id === auth.userId || tx.buyer_id === auth.userId;
  if (!isParty) {
    return err("FORBIDDEN", "Anda bukan pihak dalam transaksi ini", 403);
  }

  if (tx.status !== "FUNDED" && tx.status !== "DELIVERED") {
    return err(
      "INVALID_STATE",
      "Komplain hanya dapat dibuka saat status FUNDED atau DELIVERED",
      409
    );
  }

  // Pastikan jika Buyer punya rekening pencairan, sudah terpasang sebagai tujuan refund
  let buyerRefundAccountId = tx.buyer_refund_account_id as string | null;
  if (!buyerRefundAccountId && tx.buyer_id) {
    const { data: buyerPayout } = await admin
      .from("payout_accounts")
      .select("id")
      .eq("user_id", tx.buyer_id)
      .order("is_default", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    buyerRefundAccountId = (buyerPayout?.id as string | undefined) ?? null;
  }

  // Eksekusi pembukaan sengketa secara atomik (SELECT ... FOR UPDATE + INSERT dispute + system log)
  const { data: rpcRes, error: rpcErr } = await admin.rpc(
    "open_dispute_with_lock",
    {
      p_tx_id: tx.id,
      p_opened_by: auth.userId,
      p_reason: parsed.data.reason,
      p_buyer_refund_account_id: buyerRefundAccountId,
    }
  );

  if (rpcErr || !rpcRes) {
    if (rpcErr?.message.includes("INVALID_STATE")) {
      return err("INVALID_STATE", "Gagal membuka sengketa karena status berubah", 409);
    }
    return err("INTERNAL_ERROR", "Gagal mencatat data sengketa", 500);
  }

  const { transaction: updatedTx, dispute, opener_role: openerRole } = rpcRes as {
    transaction: Record<string, unknown>;
    dispute: { id?: string };
    opener_role: string;
  };

  await sendAdminAlert({
    level: "WARNING",
    title: `Dispute Baru (${txCode})`,
    message: `${openerRole} membuka komplain: ${parsed.data.reason}`,
    metadata: { txCode, disputeId: dispute?.id, itemAmount: tx.item_amount },
  });

  const counterpartyId =
    tx.seller_id === auth.userId
      ? (tx.buyer_id as string | null)
      : (tx.seller_id as string);
  if (counterpartyId) {
    await notifyUsers([
      {
        userId: counterpartyId,
        txCode,
        title: `Komplain dibuka oleh ${openerRole}`,
        body: `Transaksi "${tx.title}" masuk mediasi Admin dan timer dibekukan. Alasan: ${parsed.data.reason}`,
      },
    ]);
  }

  return ok({ transaction: updatedTx, dispute }, 201);
}
