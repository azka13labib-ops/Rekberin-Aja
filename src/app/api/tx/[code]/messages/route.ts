import { NextRequest } from "next/server";
import { z } from "zod";
import { getAuthenticatedUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { err, ok, zodErr } from "@/lib/api-response";
import { checkRateLimit } from "@/lib/rate-limit";

const PostMessageSchema = z.object({
  message: z
    .string()
    .trim()
    .min(1, "Pesan tidak boleh kosong")
    .max(2000, "Pesan maksimal 2000 karakter"),
  attachmentUrl: z.string().url().optional(),
  attachmentName: z.string().max(150).optional(),
});

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ code: string }> }
) {
  const auth = await getAuthenticatedUser();
  if (!auth) {
    return err("UNAUTHORIZED", "Silakan login terlebih dahulu", 401);
  }

  const rl = await checkRateLimit(`tx:msg:${auth.userId}`, 30, 60);
  if (!rl.success) {
    return err("RATE_LIMITED", "Terlalu banyak pesan. Tunggu sebentar.", 429);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return err("VALIDATION_ERROR", "Body JSON tidak valid", 400);
  }

  const parsed = PostMessageSchema.safeParse(body);
  if (!parsed.success) {
    return zodErr(parsed.error);
  }

  const { code } = await context.params;
  const txCode = code.toUpperCase();
  const admin = createAdminClient();

  const { data: tx, error } = await admin
    .from("transactions")
    .select("id, seller_id, buyer_id, status")
    .eq("tx_code", txCode)
    .single();

  if (error || !tx) {
    return err("NOT_FOUND", "Room transaksi tidak ditemukan", 404);
  }

  const isParty =
    tx.seller_id === auth.userId ||
    tx.buyer_id === auth.userId ||
    auth.role === "ADMIN";

  if (!isParty) {
    return err("FORBIDDEN", "Anda tidak memiliki akses ke chat room ini", 403);
  }

  if (!["FUNDED", "DELIVERED", "DISPUTED"].includes(tx.status as string)) {
    return err(
      "INVALID_STATE",
      "Chat hanya aktif saat status FUNDED, DELIVERED, atau DISPUTED",
      409
    );
  }

  const { data: inserted, error: insertErr } = await admin
    .from("transaction_messages")
    .insert({
      transaction_id: tx.id,
      sender_id: auth.userId,
      message: parsed.data.message,
      attachment_url: parsed.data.attachmentUrl ?? null,
      attachment_name: parsed.data.attachmentName ?? null,
      is_system_log: false,
    })
    .select("*")
    .single();

  if (insertErr || !inserted) {
    return err("INTERNAL_ERROR", "Gagal mengirim pesan", 500);
  }

  return ok({ message: inserted }, 201);
}
