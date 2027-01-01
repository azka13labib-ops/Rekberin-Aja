import crypto from "crypto";
import { NextRequest } from "next/server";
import { getAuthenticatedUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { err, ok } from "@/lib/api-response";
import { isSandboxSimulator } from "@/lib/payment-gateway";

/**
 * Endpoint khusus Sandbox Simulator lokal (hanya aktif jika PG_SERVER_KEY kosong).
 * Menyimulasikan callback settlement resmi dari Midtrans ke database via RPC atomik.
 */
export async function POST(
  _request: NextRequest,
  context: { params: Promise<{ code: string }> }
) {
  if (!isSandboxSimulator()) {
    return err(
      "FORBIDDEN",
      "Simulasi pembayaran hanya tersedia pada mode Sandbox lokal",
      403
    );
  }

  const auth = await getAuthenticatedUser();
  if (!auth) {
    return err("UNAUTHORIZED", "Silakan login terlebih dahulu", 401);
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
      "Hanya Pembeli yang terdaftar di room ini yang dapat menyimulasikan pembayaran",
      403
    );
  }

  if (tx.status !== "PENDING_PAYMENT") {
    return err("INVALID_STATE", "Transaksi sudah dibayar atau tidak aktif", 409);
  }

  const pgRef = (tx.pg_reference_id as string | null) ?? `${txCode}-${crypto.randomUUID()}`;

  const { data: rpcRes, error: rpcErr } = await admin.rpc(
    "mark_transaction_funded_with_lock",
    {
      p_pg_ref: pgRef,
      p_paid_amount: Number(tx.buyer_total),
    }
  );

  if (rpcErr) {
    return err("INTERNAL_ERROR", "Gagal memproses simulasi pembayaran", 500);
  }

  return ok(rpcRes);
}
