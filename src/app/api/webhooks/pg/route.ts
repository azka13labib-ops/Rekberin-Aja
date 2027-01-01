import { NextRequest } from "next/server";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { err, ok, zodErr } from "@/lib/api-response";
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
    return err("INTERNAL_ERROR", "Gagal memproses webhook pembayaran", 500);
  }

  return ok(data);
}
