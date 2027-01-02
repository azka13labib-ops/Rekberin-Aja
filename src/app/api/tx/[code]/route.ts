import { NextRequest } from "next/server";
import { getAuthenticatedUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { err, ok } from "@/lib/api-response";
import { checkRateLimit } from "@/lib/rate-limit";
import {
  createSnapInvoice,
  getXenditInvoiceByExternalId,
  isXenditConfigured,
} from "@/lib/payment-gateway";
import { notifyUsers } from "@/lib/notifications";
import { processDisbursementAndRecord } from "@/lib/payout";
import { isBlacklisted } from "@/lib/tx-code";

const STORAGE_PREFIX = "storage://evidence/";

function displayNameOf(user: { full_name?: string | null; email?: string | null } | null): string {
  if (!user) return "Pengguna";
  if (user.full_name && user.full_name.trim().length > 0) return user.full_name.trim();
  const email = user.email ?? "";
  return email.includes("@") ? email.split("@")[0] || "Pengguna" : "Pengguna";
}

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ code: string }> }
) {
  const { code } = await context.params;
  const txCode = code.toUpperCase();
  const auth = await getAuthenticatedUser();

  const rateKey = auth ? `tx:get:${auth.userId}` : `tx:get:anon:${txCode}`;
  const rl = await checkRateLimit(rateKey, 60, 60);
  if (!rl.success) {
    return err("RATE_LIMITED", "Terlalu banyak permintaan", 429);
  }

  const admin = createAdminClient();
  const { data: tx, error } = await admin
    .from("transactions")
    .select("*")
    .eq("tx_code", txCode)
    .single();

  if (error || !tx) {
    return err("NOT_FOUND", "Room transaksi tidak ditemukan", 404);
  }

  // Lazy Auto-Expire untuk PENDING_PAYMENT yang melewati expires_at
  if (
    tx.status === "PENDING_PAYMENT" &&
    new Date(tx.expires_at as string) <= new Date()
  ) {
    const { data: cancelled } = await admin
      .from("transactions")
      .update({ status: "CANCELLED", updated_at: new Date().toISOString() })
      .eq("id", tx.id)
      .eq("status", "PENDING_PAYMENT")
      .select("*")
      .single();
    if (cancelled) {
      Object.assign(tx, cancelled);
    }
  }

  // Lazy Sync Xendit Invoice (agar checkout Xendit Sandbox di localhost langsung terverifikasi tanpa menunggu webhook)
  if (
    tx.status === "PENDING_PAYMENT" &&
    tx.buyer_id &&
    tx.pg_reference_id &&
    isXenditConfigured()
  ) {
    try {
      const xndInv = await getXenditInvoiceByExternalId(tx.pg_reference_id as string);
      const xndStatus = xndInv?.status?.toUpperCase();
      if (xndInv && (xndStatus === "PAID" || xndStatus === "SETTLED")) {
        const paidAmount = Math.round(Number(xndInv.paid_amount ?? xndInv.amount));
        const { data: rpcData, error: rpcErr } = await admin.rpc(
          "mark_transaction_funded_with_lock",
          {
            p_pg_ref: tx.pg_reference_id as string,
            p_paid_amount: paidAmount,
          }
        );
        if (!rpcErr) {
          const { data: refreshed } = await admin
            .from("transactions")
            .select("*")
            .eq("id", tx.id)
            .single();
          if (refreshed) {
            Object.assign(tx, refreshed);
          }

          const rpcRes = rpcData as { idempotent?: boolean } | null;
          if (rpcRes && !rpcRes.idempotent) {
            const code = tx.tx_code as string;
            await notifyUsers([
              {
                userId: tx.seller_id as string,
                txCode: code,
                title: `Dana Rp ${Number(tx.buyer_total).toLocaleString("id-ID")} sudah diamankan`,
                body: `Pembayaran untuk "${tx.title}" terverifikasi via Xendit. Silakan serahkan detail akun di Deal Room agar dana segera cair.`,
              },
              {
                userId: tx.buyer_id as string,
                txCode: code,
                title: "Pembayaran terverifikasi",
                body: `Pembayaran Rp ${Number(tx.buyer_total).toLocaleString("id-ID")} untuk "${tx.title}" sudah masuk Escrow.`,
              },
            ]);
          }
        }
      }
    } catch {
      // Abaikan error sementara saat polling Xendit agar halaman room tetap terbuka
    }
  }

  // Lazy Auto-Release / Hold Garansi selesai saat DELIVERED melewati auto_release_at
  // Memastikan lokal dev & self-host tetap mengeksekusi auto-release tanpa menunggu Vercel Cron
  if (
    tx.status === "DELIVERED" &&
    tx.auto_release_at &&
    new Date(tx.auto_release_at as string) <= new Date()
  ) {
    const payoutRef = `PAYOUT-AUTO-${tx.tx_code}-${Date.now()}`;
    const label =
      tx.payout_mode === "HOLD_GARANSI"
        ? `Masa Hold Garansi (${tx.hold_hours} jam) selesai tanpa komplain.`
        : "Batas waktu Auto-Release 24 jam berakhir.";

    const { error: rpcErr } = await admin.rpc("complete_transaction_with_lock", {
      p_tx_id: tx.id,
      p_payout_ref: payoutRef,
      p_actor_note: `${label} Dana Rp${Number(tx.seller_net).toLocaleString("id-ID")} dicairkan otomatis ke penjual.`,
    });

    if (!rpcErr) {
      await processDisbursementAndRecord({
        transactionId: tx.id as string,
        txCode: tx.tx_code as string,
        payoutReferenceId: payoutRef,
        amount: Number(tx.seller_net),
        payoutAccountId: tx.seller_payout_account_id as string,
      });

      const { data: refreshed } = await admin
        .from("transactions")
        .select("*")
        .eq("id", tx.id)
        .single();
      if (refreshed) {
        Object.assign(tx, refreshed);
      }
    }
  }

  const isSeller = auth?.userId === tx.seller_id;
  const isBuyer = auth?.userId === tx.buyer_id;
  const isAdmin = auth?.role === "ADMIN";
  const isParty = isSeller || isBuyer || isAdmin;

  // Non-party hanya boleh melihat ringkasan publik saat PENDING_PAYMENT
  if (!isParty && tx.status !== "PENDING_PAYMENT") {
    return err(
      "FORBIDDEN",
      "Anda tidak memiliki akses ke room transaksi ini",
      403
    );
  }

  // Ambil nama pihak transaksi agar Penjual & Pembeli tahu dengan siapa mereka bertransaksi
  const partyIds = [tx.seller_id as string, ...(tx.buyer_id ? [tx.buyer_id as string] : [])];
  const { data: partyProfiles } = await admin
    .from("users")
    .select("id, full_name, email")
    .in("id", partyIds);

  const sellerProfile = partyProfiles?.find((u) => u.id === tx.seller_id) ?? null;
  const buyerProfile = tx.buyer_id
    ? partyProfiles?.find((u) => u.id === tx.buyer_id) ?? null
    : null;

  const parties = {
    sellerName: displayNameOf(sellerProfile),
    buyerName: buyerProfile ? displayNameOf(buyerProfile) : null,
  };

  if (!isParty) {
    return ok({
      transaction: {
        id: tx.id,
        tx_code: tx.tx_code,
        title: tx.title,
        description: tx.description,
        item_amount: tx.item_amount,
        admin_fee: tx.admin_fee,
        buyer_total: tx.buyer_total,
        seller_net: tx.seller_net,
        fee_bearer: tx.fee_bearer,
        payout_mode: tx.payout_mode,
        hold_hours: tx.hold_hours,
        status: tx.status,
        buyer_id: tx.buyer_id,
        expires_at: tx.expires_at,
        created_at: tx.created_at,
      },
      messages: [],
      dispute: null,
      parties,
      sellerPayoutAccount: null,
      viewerRole: "GUEST",
      isAuthenticated: Boolean(auth),
      hasBuyer: Boolean(tx.buyer_id),
    });
  }

  const [{ data: rawMessages }, { data: dispute }, sellerPayoutRes] =
    await Promise.all([
      admin
        .from("transaction_messages")
        .select("*")
        .eq("transaction_id", tx.id)
        .order("created_at", { ascending: true }),
      admin
        .from("disputes")
        .select("*")
        .eq("transaction_id", tx.id)
        .maybeSingle(),
      isSeller || isAdmin
        ? admin
            .from("payout_accounts")
            .select("id, bank_code, account_number, account_holder")
            .eq("id", tx.seller_payout_account_id)
            .maybeSingle()
        : Promise.resolve({ data: null }),
    ]);

  // Resolve fresh short-lived signed URLs for permanent storage://evidence/ paths
  const messages = await Promise.all(
    (rawMessages ?? []).map(async (msg) => {
      const url = msg.attachment_url as string | null;
      if (url && url.startsWith(STORAGE_PREFIX)) {
        const storagePath = url.slice(STORAGE_PREFIX.length);
        const { data: signed } = await admin.storage
          .from("evidence")
          .createSignedUrl(storagePath, 3600);
        return {
          ...msg,
          attachment_url: signed?.signedUrl ?? null,
        };
      }
      return msg;
    })
  );

  // Jangan ekspos pg_payment_url ke selain BUYER
  const safeTx = {
    ...tx,
    pg_payment_url: isBuyer ? tx.pg_payment_url : null,
  };

  return ok({
    transaction: safeTx,
    messages,
    dispute: dispute ?? null,
    parties,
    sellerPayoutAccount: sellerPayoutRes.data ?? null,
    viewerRole: isAdmin ? "ADMIN" : isSeller ? "SELLER" : "BUYER",
    isAuthenticated: true,
    hasBuyer: Boolean(tx.buyer_id),
  });
}

/**
 * POST /api/tx/[code] — Buyer bergabung ke room transaksi & menerbitkan invoice PG dengan data Buyer
 */
export async function POST(
  _request: NextRequest,
  context: { params: Promise<{ code: string }> }
) {
  const auth = await getAuthenticatedUser();
  if (!auth) {
    return err("UNAUTHORIZED", "Silakan login terlebih dahulu untuk bergabung", 401);
  }
  if (auth.isBanned) {
    return err("FORBIDDEN", "Akun Anda diblokir oleh sistem", 403);
  }

  const rl = await checkRateLimit(`tx:join:${auth.userId}`, 10, 60);
  if (!rl.success) {
    return err("RATE_LIMITED", "Terlalu banyak permintaan", 429);
  }

  const { code } = await context.params;
  const txCode = code.toUpperCase();
  const admin = createAdminClient();

  const bl = await isBlacklisted(admin, [
    { type: "EMAIL", value: auth.email },
    { type: "PHONE", value: auth.phone },
  ]);
  if (bl.blocked) {
    return err("BLACKLISTED", `Akses ditolak: ${bl.reason}`, 403);
  }

  const { data: tx, error } = await admin
    .from("transactions")
    .select("*")
    .eq("tx_code", txCode)
    .single();

  if (error || !tx) {
    return err("NOT_FOUND", "Room transaksi tidak ditemukan", 404);
  }

  if (tx.seller_id === auth.userId) {
    return err(
      "SAME_PARTY",
      "Penjual tidak dapat bergabung sebagai Pembeli di room sendiri",
      400
    );
  }

  if (tx.status !== "PENDING_PAYMENT") {
    return err(
      "INVALID_STATE",
      "Room tidak lagi dalam status menunggu pembayaran",
      409
    );
  }

  if (new Date(tx.expires_at as string) <= new Date()) {
    await admin
      .from("transactions")
      .update({ status: "CANCELLED", updated_at: new Date().toISOString() })
      .eq("id", tx.id)
      .eq("status", "PENDING_PAYMENT");
    return err(
      "INVALID_STATE",
      "Room sudah melewati batas waktu pembayaran 2 jam",
      409
    );
  }

  if (tx.buyer_id && tx.buyer_id !== auth.userId) {
    return err(
      "ROOM_OCCUPIED",
      "Room ini sudah diisi oleh pembeli lain",
      409
    );
  }

  if (tx.buyer_id === auth.userId) {
    return ok({ joined: true, transaction: tx });
  }

  // Ambil rekening default pembeli (jika ada) untuk keperluan refund jika sengketa
  const { data: buyerPayout } = await admin
    .from("payout_accounts")
    .select("id")
    .eq("user_id", auth.userId)
    .order("is_default", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  // Buat Snap Invoice dengan identitas Pembeli yang sebenarnya
  const pgOrderId = `${txCode}-${Date.now()}`;
  let snap;
  try {
    snap = await createSnapInvoice({
      orderId: pgOrderId,
      grossAmount: Number(tx.buyer_total),
      title: tx.title as string,
      allowVirtualAccount: Number(tx.item_amount) > 100_000,
      customerEmail: auth.email,
      customerName: auth.fullName ?? undefined,
      txCode,
    });
  } catch (e) {
    console.error("[POST /api/tx/[code]] createSnapInvoice failed:", e);
    return err(
      "INTERNAL_ERROR",
      "Gagal membuat tagihan pembayaran. Periksa konfigurasi payment gateway.",
      502
    );
  }

  const { data: updated, error: updateErr } = await admin
    .from("transactions")
    .update({
      buyer_id: auth.userId,
      buyer_refund_account_id: buyerPayout?.id ?? null,
      pg_reference_id: snap.pgReferenceId,
      pg_payment_url: snap.paymentUrl,
      updated_at: new Date().toISOString(),
    })
    .eq("id", tx.id)
    .is("buyer_id", null)
    .select("*")
    .single();

  if (updateErr || !updated) {
    return err("ROOM_OCCUPIED", "Room baru saja diisi oleh pembeli lain", 409);
  }

  await admin.from("transaction_messages").insert({
    transaction_id: tx.id,
    sender_id: null,
    message: `Pembeli (${auth.fullName || auth.email.split("@")[0]}) telah bergabung ke room transaksi.`,
    is_system_log: true,
  });

  await notifyUsers([
    {
      userId: tx.seller_id as string,
      txCode,
      title: "Pembeli telah bergabung",
      body: `Pembeli (${auth.fullName || auth.email.split("@")[0]}) masuk ke room ${txCode} (${tx.title}) dan siap membayar.`,
    },
  ]);

  return ok({ joined: true, transaction: updated });
}
