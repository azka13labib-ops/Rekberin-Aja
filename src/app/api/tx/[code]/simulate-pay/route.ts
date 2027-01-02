import crypto from "crypto";
import { NextRequest } from "next/server";
import { getAuthenticatedUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { err, ok } from "@/lib/api-response";
import { notifyUsers } from "@/lib/notifications";
import { isSandboxSimulator } from "@/lib/payment-gateway";

/**
 * Endpoint khusus Sandbox Simulator lokal (hanya aktif jika PG_SERVER_KEY kosong).
 * Menyimulasikan callback settlement resmi dari Midtrans ke database via RPC atomik.
 */
export async function POST(
  _request: NextRequest,
  context: { params: Promise<{ code: string }> }
) {
  const isProdPg = process.env.PG_IS_PRODUCTION === "true";
  const isSandboxMode =
    isSandboxSimulator() || process.env.NEXT_PUBLIC_SANDBOX_MODE === "true";

  if (isProdPg || !isSandboxMode) {
    return err(
      "FORBIDDEN",
      "Simulasi pembayaran hanya tersedia pada mode Sandbox",
      403
    );
  }

  const auth = await getAuthenticatedUser();
  if (!auth) {
    return err("UNAUTHORIZED", "Silakan login terlebih dahulu", 401);
  }
  if (auth.isBanned) {
    return err("FORBIDDEN", "Akun Anda diblokir oleh sistem", 403);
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
    if (rpcErr.message.includes("TX_EXPIRED")) {
      return err("INVALID_STATE", "Room sudah melewati batas waktu 2 jam dan dibatalkan", 409);
    }
    if (rpcErr.message.includes("BUYER_NOT_JOINED")) {
      return err("INVALID_STATE", "Pembeli belum bergabung ke room transaksi", 409);
    }
    return err("INTERNAL_ERROR", "Gagal memproses simulasi pembayaran", 500);
  }

  await notifyUsers([
    {
      userId: tx.seller_id as string,
      txCode,
      title: "Dana sudah diamankan di Escrow",
      body: `Pembeli telah membayar Rp${Number(tx.buyer_total).toLocaleString("id-ID")} untuk "${tx.title}". Silakan serahkan akun/jasa lalu klik Tandai Dikirim.`,
    },
    {
      userId: tx.buyer_id as string,
      txCode,
      title: "Pembayaran terverifikasi",
      body: `Pembayaran Rp${Number(tx.buyer_total).toLocaleString("id-ID")} untuk "${tx.title}" sudah masuk Escrow. Menunggu penjual menyerahkan pesanan.`,
    },
  ]);

  return ok(rpcRes);
}
