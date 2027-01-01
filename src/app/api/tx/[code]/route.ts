import { NextRequest } from "next/server";
import { getAuthenticatedUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { err, ok } from "@/lib/api-response";
import { checkRateLimit } from "@/lib/rate-limit";
import { isBlacklisted } from "@/lib/tx-code";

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

  const isSeller = auth?.userId === tx.seller_id;
  const isBuyer = auth?.userId === tx.buyer_id;
  const isAdmin = auth?.role === "ADMIN";
  const isParty = isSeller || isBuyer || isAdmin;

  // Non-party hanya boleh melihat ringkasan publik saat PENDING_PAYMENT & belum ada buyer
  if (!isParty && tx.status !== "PENDING_PAYMENT") {
    return err(
      "FORBIDDEN",
      "Anda tidak memiliki akses ke room transaksi ini",
      403
    );
  }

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
      viewerRole: "GUEST",
    });
  }

  const [{ data: messages }, { data: dispute }] = await Promise.all([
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
  ]);

  return ok({
    transaction: tx,
    messages: messages ?? [],
    dispute: dispute ?? null,
    viewerRole: isAdmin ? "ADMIN" : isSeller ? "SELLER" : "BUYER",
  });
}

/**
 * POST /api/tx/[code] — Buyer bergabung ke room transaksi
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

  const { data: updated, error: updateErr } = await admin
    .from("transactions")
    .update({
      buyer_id: auth.userId,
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
    message: "Pembeli telah bergabung ke room transaksi.",
    is_system_log: true,
  });

  return ok({ joined: true, transaction: updated });
}
