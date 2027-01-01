import { NextRequest } from "next/server";
import { getAuthenticatedUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { err, ok } from "@/lib/api-response";
import { checkRateLimit } from "@/lib/rate-limit";

export async function POST(
  _request: NextRequest,
  context: { params: Promise<{ code: string }> }
) {
  const auth = await getAuthenticatedUser();
  if (!auth) {
    return err("UNAUTHORIZED", "Silakan login terlebih dahulu", 401);
  }

  const rl = await checkRateLimit(`tx:deliver:${auth.userId}`, 10, 60);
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

  if (tx.seller_id !== auth.userId) {
    return err(
      "FORBIDDEN",
      "Hanya Penjual yang dapat menandai barang/akun telah dikirim",
      403
    );
  }

  if (tx.status !== "FUNDED") {
    return err(
      "INVALID_STATE",
      "Transaksi hanya dapat ditandai dikirim dari status FUNDED",
      409
    );
  }

  const now = new Date();
  const autoReleaseHours = 24;
  const autoReleaseAt = new Date(
    now.getTime() + autoReleaseHours * 60 * 60 * 1000
  ).toISOString();

  const { data: updated, error: updateErr } = await admin
    .from("transactions")
    .update({
      status: "DELIVERED",
      delivered_at: now.toISOString(),
      auto_release_at: autoReleaseAt,
      updated_at: now.toISOString(),
    })
    .eq("id", tx.id)
    .eq("status", "FUNDED")
    .select("*")
    .single();

  if (updateErr || !updated) {
    return err(
      "INVALID_STATE",
      "Status transaksi berubah saat memproses pengiriman",
      409
    );
  }

  await admin.from("transaction_messages").insert({
    transaction_id: tx.id,
    sender_id: null,
    message: `Penjual menandai akun/jasa telah diserahkan. Timer Auto-Release ${autoReleaseHours} jam aktif hingga ${new Date(autoReleaseAt).toLocaleString("id-ID")}.`,
    is_system_log: true,
  });

  return ok({ transaction: updated });
}
