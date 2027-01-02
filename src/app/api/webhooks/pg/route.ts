import { NextRequest } from "next/server";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { err, ok, zodErr } from "@/lib/api-response";
import { notifyUsers } from "@/lib/notifications";
import { verifyMidtransSignature } from "@/lib/payment-gateway";

const MidtransWebhookSchema = z.object({
  order_id: z.string().min(1),
  status_code: z.string().min(1),
  gross_amount: z.union([z.string().min(1), z.number()]),
  signature_key: z.string().min(1),
  transaction_status: z.string().min(1),
  fraud_status: z.string().optional(),
});

export async function POST(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return err("VALIDATION_ERROR", "Payload webhook tidak valid", 400);
  }

  const parsed = MidtransWebhookSchema.safeParse(body);
  if (!parsed.success) {
    return zodErr(parsed.error);
  }

  const payload = parsed.data;
  const grossAmountStr = String(payload.gross_amount);

  const validSignature = verifyMidtransSignature({
    orderId: payload.order_id,
    statusCode: payload.status_code,
    grossAmount: grossAmountStr,
    signatureKey: payload.signature_key,
  });

  if (!validSignature) {
    return err("INVALID_SIGNATURE", "Signature webhook tidak valid", 401);
  }

  const isPaid =
    payload.transaction_status === "settlement" ||
    (payload.transaction_status === "capture" &&
      payload.fraud_status !== "challenge");

  if (!isPaid) {
    return ok({ received: true, ignored: true, status: payload.transaction_status });
  }

  const paidAmount = Math.round(Number(grossAmountStr));
  if (!Number.isSafeInteger(paidAmount) || paidAmount <= 0) {
    return err("VALIDATION_ERROR", "Nominal gross_amount tidak valid", 400);
  }

  const admin = createAdminClient();
  const { data, error } = await admin.rpc("mark_transaction_funded_with_lock", {
    p_pg_ref: payload.order_id,
    p_paid_amount: paidAmount,
  });

  if (error) {
    if (error.message.includes("TX_NOT_FOUND")) {
      return err("NOT_FOUND", "Transaksi tidak ditemukan", 404);
    }
    if (error.message.includes("AMOUNT_MISMATCH")) {
      return err("VALIDATION_ERROR", "Nominal pembayaran tidak sesuai", 400);
    }
    if (error.message.includes("BUYER_NOT_JOINED")) {
      return err("INVALID_STATE", "Pembeli belum bergabung ke room transaksi", 409);
    }
    if (error.message.includes("TX_EXPIRED")) {
      return err("INVALID_STATE", "Transaksi sudah kedaluwarsa dan dibatalkan", 409);
    }
    return err("INTERNAL_ERROR", "Gagal memproses webhook pembayaran", 500);
  }

  const rpcResult = data as {
    idempotent?: boolean;
    tx_code?: string;
    transaction_id?: string;
  } | null;

  if (rpcResult && !rpcResult.idempotent && rpcResult.transaction_id) {
    const { data: txRow } = await admin
      .from("transactions")
      .select("tx_code, title, seller_id, buyer_id, buyer_total")
      .eq("id", rpcResult.transaction_id)
      .single();

    if (txRow) {
      const code = txRow.tx_code as string;
      const targets = [
        {
          userId: txRow.seller_id as string,
          txCode: code,
          title: "Dana sudah diamankan di Escrow",
          body: `Pembayaran Rp${Number(txRow.buyer_total).toLocaleString("id-ID")} untuk "${txRow.title}" terverifikasi. Silakan kirim pesanan dan tandai Dikirim.`,
        },
      ];
      if (txRow.buyer_id) {
        targets.push({
          userId: txRow.buyer_id as string,
          txCode: code,
          title: "Pembayaran terverifikasi",
          body: `Pembayaran Rp${Number(txRow.buyer_total).toLocaleString("id-ID")} untuk "${txRow.title}" sudah masuk Escrow.`,
        });
      }
      await notifyUsers(targets);
    }
  }

  return ok(data);
}
