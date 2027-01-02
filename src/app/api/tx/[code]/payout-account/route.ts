import { NextRequest } from "next/server";
import { z } from "zod";
import { getAuthenticatedUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { err, ok, zodErr } from "@/lib/api-response";
import { checkRateLimit } from "@/lib/rate-limit";
import { isBlacklisted } from "@/lib/tx-code";

const SwapPayoutAccountSchema = z.object({
  payoutAccountId: z.string().uuid("ID rekening tidak valid"),
});

/**
 * PATCH /api/tx/[code]/payout-account — Ganti rekening tujuan saat payout_status === FAILED
 * (Seller untuk status COMPLETED, Buyer untuk status REFUNDED)
 */
export async function PATCH(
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

  const rl = await checkRateLimit(`tx:swap-payout:${auth.userId}`, 10, 60);
  if (!rl.success) {
    return err("RATE_LIMITED", "Terlalu banyak permintaan", 429);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return err("VALIDATION_ERROR", "Body JSON tidak valid", 400);
  }

  const parsed = SwapPayoutAccountSchema.safeParse(body);
  if (!parsed.success) {
    return zodErr(parsed.error);
  }

  const { code } = await context.params;
  const txCode = code.toUpperCase();
  const admin = createAdminClient();

  const { data: tx } = await admin
    .from("transactions")
    .select("*")
    .eq("tx_code", txCode)
    .single();

  if (!tx) {
    return err("NOT_FOUND", "Room transaksi tidak ditemukan", 404);
  }

  if (tx.payout_status !== "FAILED") {
    return err(
      "INVALID_STATE",
      "Rekening tujuan hanya bisa diganti jika pencairan berstatus FAILED",
      409
    );
  }

  const isSellerRecovery = tx.status === "COMPLETED" && tx.seller_id === auth.userId;
  const isBuyerRecovery = tx.status === "REFUNDED" && tx.buyer_id === auth.userId;

  if (!isSellerRecovery && !isBuyerRecovery) {
    return err("FORBIDDEN", "Anda tidak berhak mengubah rekening pencairan transaksi ini", 403);
  }

  const { data: account } = await admin
    .from("payout_accounts")
    .select("id, bank_code, account_number, account_holder")
    .eq("id", parsed.data.payoutAccountId)
    .eq("user_id", auth.userId)
    .single();

  if (!account) {
    return err("NOT_FOUND", "Rekening tidak ditemukan atau bukan milik Anda", 404);
  }

  const bl = await isBlacklisted(admin, [
    { type: "BANK_ACCOUNT", value: account.account_number as string },
  ]);
  if (bl.blocked) {
    return err("BLACKLISTED", "Rekening ini diblokir oleh sistem keamanan", 403);
  }

  const updateFields = isSellerRecovery
    ? { seller_payout_account_id: account.id, updated_at: new Date().toISOString() }
    : { buyer_refund_account_id: account.id, updated_at: new Date().toISOString() };

  const { error: updateErr } = await admin
    .from("transactions")
    .update(updateFields)
    .eq("id", tx.id)
    .eq("payout_status", "FAILED");

  if (updateErr) {
    return err("INTERNAL_ERROR", "Gagal memperbarui rekening tujuan", 500);
  }

  await admin.from("transaction_messages").insert({
    transaction_id: tx.id,
    sender_id: null,
    message: `${isSellerRecovery ? "Penjual" : "Pembeli"} memperbarui rekening tujuan pencairan ke ${account.bank_code}. Siap untuk Retry Disbursement oleh Admin.`,
    is_system_log: true,
  });

  return ok({ updated: true, account });
}
