import { NextRequest } from "next/server";
import { getAuthenticatedUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { err, ok } from "@/lib/api-response";
import { checkRateLimit } from "@/lib/rate-limit";
import {
  getXenditInvoiceByExternalId,
  isXenditConfigured,
} from "@/lib/payment-gateway";

/**
 * POST /api/tx/[code]/leave — Pembeli keluar dari room sebelum membayar
 */
export async function POST(
  _request: NextRequest,
  context: { params: Promise<{ code: string }> }
) {
  const auth = await getAuthenticatedUser();
  if (!auth) {
    return err("UNAUTHORIZED", "Silakan login terlebih dahulu", 401);
  }

  const rl = await checkRateLimit(`tx:leave:${auth.userId}`, 10, 60);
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

  if (tx.buyer_id !== auth.userId) {
    return err("FORBIDDEN", "Anda bukan Pembeli pada room ini", 403);
  }

  if (tx.status !== "PENDING_PAYMENT") {
    return err(
      "INVALID_STATE",
      "Tidak dapat keluar dari room setelah pembayaran diproses",
      409
    );
  }

  // Cegah race condition: jika invoice Xendit sudah PAID tapi webhook/sync belum masuk, tolak leave
  if (tx.pg_reference_id && isXenditConfigured()) {
    const liveInv = await getXenditInvoiceByExternalId(tx.pg_reference_id as string);
    const invStatus = liveInv?.status?.toUpperCase();
    if (invStatus === "PAID" || invStatus === "SETTLED") {
      return err(
        "INVALID_STATE",
        "Pembayaran sudah terdeteksi masuk di Xendit. Silakan muat ulang halaman.",
        409
      );
    }
  }

  const { data: updated, error: updateErr } = await admin
    .from("transactions")
    .update({
      buyer_id: null,
      buyer_refund_account_id: null,
      pg_reference_id: null,
      pg_payment_url: null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", tx.id)
    .eq("status", "PENDING_PAYMENT")
    .eq("buyer_id", auth.userId)
    .select("id")
    .maybeSingle();

  if (updateErr || !updated) {
    return err("INVALID_STATE", "Status room berubah saat keluar dari room", 409);
  }

  await admin.from("transaction_messages").insert({
    transaction_id: tx.id,
    sender_id: null,
    message: "Pembeli membatalkan keikutsertaan dan keluar dari room sebelum pembayaran.",
    is_system_log: true,
  });

  return ok({ left: true });
}
