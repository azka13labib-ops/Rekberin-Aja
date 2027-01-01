import { NextRequest } from "next/server";
import { getAuthenticatedUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { err, ok, zodErr } from "@/lib/api-response";
import { checkRateLimit } from "@/lib/rate-limit";
import { calculateEscrowBreakdown } from "@/lib/fee-calculator";
import { createSnapInvoice } from "@/lib/payment-gateway";
import { generateTxCode, isBlacklisted } from "@/lib/tx-code";
import { CreateTxSchema } from "@/types/escrow";

export async function GET() {
  const auth = await getAuthenticatedUser();
  if (!auth) {
    return err("UNAUTHORIZED", "Silakan login terlebih dahulu", 401);
  }

  const rl = await checkRateLimit(`tx:list:${auth.userId}`, 60, 60);
  if (!rl.success) {
    return err("RATE_LIMITED", "Terlalu banyak permintaan", 429);
  }

  const admin = createAdminClient();
  const { data, error } = await admin
    .from("transactions")
    .select("*")
    .or(`seller_id.eq.${auth.userId},buyer_id.eq.${auth.userId}`)
    .order("created_at", { ascending: false })
    .limit(100);

  if (error) {
    return err("INTERNAL_ERROR", "Gagal mengambil daftar transaksi", 500);
  }

  return ok({ transactions: data ?? [] });
}

export async function POST(request: NextRequest) {
  const auth = await getAuthenticatedUser();
  if (!auth) {
    return err("UNAUTHORIZED", "Silakan login terlebih dahulu", 401);
  }
  if (auth.isBanned) {
    return err("FORBIDDEN", "Akun Anda diblokir oleh sistem", 403);
  }

  const rl = await checkRateLimit(`tx:create:${auth.userId}`, 10, 60);
  if (!rl.success) {
    return err(
      "RATE_LIMITED",
      "Batas pembuatan room (10/menit) tercapai. Tunggu sebentar.",
      429
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return err("VALIDATION_ERROR", "Body JSON tidak valid", 400);
  }

  const parsed = CreateTxSchema.safeParse(body);
  if (!parsed.success) {
    return zodErr(parsed.error);
  }

  const input = parsed.data;
  const admin = createAdminClient();

  // Pastikan rekening pencairan milik seller
  const { data: payoutAcc, error: payoutErr } = await admin
    .from("payout_accounts")
    .select("id, account_number, bank_code")
    .eq("id", input.sellerPayoutAccountId)
    .eq("user_id", auth.userId)
    .single();

  if (payoutErr || !payoutAcc) {
    return err(
      "NOT_FOUND",
      "Rekening pencairan tidak ditemukan atau bukan milik Anda",
      404
    );
  }

  // Cek Blacklist pada email, no HP, dan nomor rekening seller
  const bl = await isBlacklisted(admin, [
    { type: "EMAIL", value: auth.email },
    { type: "PHONE", value: auth.phone },
    { type: "BANK_ACCOUNT", value: payoutAcc.account_number as string },
  ]);

  if (bl.blocked) {
    return err(
      "BLACKLISTED",
      `Transaksi ditolak: ${bl.reason}`,
      403
    );
  }

  // Server-Side Authority: hitung ulang seluruh nominal
  const breakdown = calculateEscrowBreakdown(input.itemAmount, input.feeBearer);
  const txCode = generateTxCode();
  const pgOrderId = `${txCode}-${Date.now()}`;
  const expiresAt = new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString();

  const snap = await createSnapInvoice({
    orderId: pgOrderId,
    grossAmount: breakdown.buyerTotal,
    title: input.title,
    allowVirtualAccount: breakdown.allowVirtualAccount,
    customerEmail: auth.email,
    customerName: auth.fullName ?? undefined,
    txCode,
  });

  const { data: createdTx, error: insertErr } = await admin
    .from("transactions")
    .insert({
      tx_code: txCode,
      title: input.title,
      description: input.description || null,
      seller_id: auth.userId,
      seller_payout_account_id: payoutAcc.id,
      item_amount: breakdown.itemAmount,
      admin_fee: breakdown.adminFee,
      buyer_total: breakdown.buyerTotal,
      seller_net: breakdown.sellerNet,
      fee_bearer: breakdown.feeBearer,
      payout_mode: input.payoutMode,
      hold_hours: input.holdHours,
      status: "PENDING_PAYMENT",
      payout_status: "NOT_STARTED",
      pg_reference_id: snap.pgReferenceId,
      pg_payment_url: snap.paymentUrl,
      expires_at: expiresAt,
    })
    .select("*")
    .single();

  if (insertErr || !createdTx) {
    return err("INTERNAL_ERROR", "Gagal membuat room transaksi", 500);
  }

  await admin.from("transaction_messages").insert({
    transaction_id: createdTx.id,
    sender_id: null,
    message: `Room ${txCode} dibuat oleh Penjual. Menunggu Pembeli bergabung & menyelesaikan pembayaran sebelum ${new Date(expiresAt).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" })}.`,
    is_system_log: true,
  });

  const appUrl =
    process.env.NEXT_PUBLIC_APP_URL?.replace(/\/$/, "") ||
    "http://localhost:3000";

  return ok(
    {
      tx_code: createdTx.tx_code,
      shareUrl: `${appUrl}/tx/${createdTx.tx_code}`,
      item_amount: createdTx.item_amount,
      admin_fee: createdTx.admin_fee,
      buyer_total: createdTx.buyer_total,
      seller_net: createdTx.seller_net,
      status: createdTx.status,
      pg_payment_url: createdTx.pg_payment_url,
      allow_virtual_account: breakdown.allowVirtualAccount,
    },
    201
  );
}
