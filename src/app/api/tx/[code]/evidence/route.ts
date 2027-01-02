import crypto from "crypto";
import { NextRequest } from "next/server";
import { getAuthenticatedUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { err, ok } from "@/lib/api-response";
import { checkRateLimit } from "@/lib/rate-limit";

const MAX_FILE_BYTES = 5 * 1024 * 1024; // 5 MB
const ALLOWED_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/pdf",
]);

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ code: string }> }
) {
  const auth = await getAuthenticatedUser();
  if (!auth) {
    return err("UNAUTHORIZED", "Silakan login terlebih dahulu", 401);
  }
  if (auth.isBanned) {
    return err("FORBIDDEN", "Akun Anda diblokir oleh sistem", 403);
  }

  const rl = await checkRateLimit(`tx:upload:${auth.userId}`, 10, 60);
  if (!rl.success) {
    return err("RATE_LIMITED", "Terlalu banyak unggahan. Tunggu sebentar.", 429);
  }

  const { code } = await context.params;
  const txCode = code.toUpperCase();
  const admin = createAdminClient();

  const { data: tx } = await admin
    .from("transactions")
    .select("id, seller_id, buyer_id, status")
    .eq("tx_code", txCode)
    .single();

  if (!tx) {
    return err("NOT_FOUND", "Room transaksi tidak ditemukan", 404);
  }

  const isParty =
    tx.seller_id === auth.userId ||
    tx.buyer_id === auth.userId ||
    auth.role === "ADMIN";
  if (!isParty) {
    return err("FORBIDDEN", "Anda tidak memiliki akses mengunggah bukti", 403);
  }

  if (!["FUNDED", "DELIVERED", "DISPUTED"].includes(tx.status as string)) {
    return err("INVALID_STATE", "Unggah bukti hanya aktif saat transaksi berjalan", 409);
  }

  const formData = await request.formData();
  const file = formData.get("file");

  if (!(file instanceof File)) {
    return err("VALIDATION_ERROR", "File bukti wajib disertakan", 400);
  }

  if (file.size > MAX_FILE_BYTES) {
    return err("VALIDATION_ERROR", "Ukuran file maksimal 5 MB", 400);
  }

  if (!ALLOWED_MIME_TYPES.has(file.type)) {
    return err(
      "VALIDATION_ERROR",
      "Format file hanya boleh JPG, PNG, WEBP, atau PDF",
      400
    );
  }

  const ext = file.name.split(".").pop()?.toLowerCase() || "bin";
  const storagePath = `${txCode}/${Date.now()}-${crypto.randomUUID().slice(0, 8)}.${ext}`;
  const buffer = Buffer.from(await file.arrayBuffer());

  const { error: uploadErr } = await admin.storage
    .from("evidence")
    .upload(storagePath, buffer, {
      contentType: file.type,
      upsert: false,
    });

  if (uploadErr) {
    return err("INTERNAL_ERROR", "Gagal mengunggah bukti ke penyimpanan", 500);
  }

  const { data: signedData } = await admin.storage
    .from("evidence")
    .createSignedUrl(storagePath, 3600);

  // Simpan storage://evidence/<path> secara permanen di DB agar tidak pernah expired!
  return ok(
    {
      attachmentUrl: `storage://evidence/${storagePath}`,
      previewUrl: signedData?.signedUrl ?? null,
      attachmentName: file.name,
      storagePath,
    },
    201
  );
}
