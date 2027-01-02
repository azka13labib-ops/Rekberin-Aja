import crypto from "crypto";
import { NextRequest } from "next/server";
import { getAuthenticatedUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { err, ok } from "@/lib/api-response";
import { checkRateLimit } from "@/lib/rate-limit";

const MAX_FILE_BYTES = 5 * 1024 * 1024; // 5 MB

function detectVerifiedFileType(
  buf: Buffer
): { ext: string; mime: string } | null {
  if (buf.length < 12) return null;
  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return { ext: "jpg", mime: "image/jpeg" };
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return { ext: "png", mime: "image/png" };
  }
  // WEBP: RIFF....WEBP
  if (
    buf.subarray(0, 4).toString("ascii") === "RIFF" &&
    buf.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return { ext: "webp", mime: "image/webp" };
  }
  // PDF: %PDF-
  if (buf.subarray(0, 5).toString("ascii") === "%PDF-") {
    return { ext: "pdf", mime: "application/pdf" };
  }
  return null;
}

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

  const buffer = Buffer.from(await file.arrayBuffer());
  const detected = detectVerifiedFileType(buffer);
  if (!detected) {
    return err(
      "VALIDATION_ERROR",
      "Isi file tidak valid. Hanya gambar JPG, PNG, WEBP, atau dokumen PDF asli yang diizinkan.",
      400
    );
  }

  const storagePath = `${txCode}/${Date.now()}-${crypto.randomUUID().slice(0, 8)}.${detected.ext}`;

  const { error: uploadErr } = await admin.storage
    .from("evidence")
    .upload(storagePath, buffer, {
      contentType: detected.mime,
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
