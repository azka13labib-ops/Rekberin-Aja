import { NextRequest } from "next/server";
import { getAuthenticatedUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { err, ok } from "@/lib/api-response";
import { checkRateLimit } from "@/lib/rate-limit";

/**
 * POST /api/tx/[code]/cancel — Seller (atau Admin) membatalkan room sebelum dibayar
 */
export async function POST(
  _request: NextRequest,
  context: { params: Promise<{ code: string }> }
) {
  const auth = await getAuthenticatedUser();
  if (!auth) {
    return err("UNAUTHORIZED", "Silakan login terlebih dahulu", 401);
  }
  if (auth.isBanned) {
    return err("FORBIDDEN", "Akun Anda diblokir oleh sistem", 403);
  }

  const rl = await checkRateLimit(`tx:cancel:${auth.userId}`, 10, 60);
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
    return err("NOT_FOUND", "Room transaksi tidak ditemukan", 404);
  }

  const isSellerOrAdmin = tx.seller_id === auth.userId || auth.role === "ADMIN";
  if (!isSellerOrAdmin) {
    return err(
      "FORBIDDEN",
      "Hanya Penjual yang dapat membatalkan room sebelum dibayar",
      403
    );
  }

  if (tx.status !== "PENDING_PAYMENT") {
    return err(
      "INVALID_STATE",
      "Room tidak dapat dibatalkan setelah pembayaran terverifikasi",
      409
    );
  }

  const { data: updated, error: updateErr } = await admin
    .from("transactions")
    .update({
      status: "CANCELLED",
      updated_at: new Date().toISOString(),
    })
    .eq("id", tx.id)
    .eq("status", "PENDING_PAYMENT")
    .select("*")
    .single();

  if (updateErr || !updated) {
    return err(
      "INVALID_STATE",
      "Status room berubah saat membatalkan transaksi",
      409
    );
  }

  await admin.from("transaction_messages").insert({
    transaction_id: tx.id,
    sender_id: null,
    message:
      auth.role === "ADMIN"
        ? "Room dibatalkan oleh Admin sebelum pembayaran."
        : "Room dibatalkan oleh Penjual sebelum pembayaran.",
    is_system_log: true,
  });

  return ok({ transaction: updated });
}
