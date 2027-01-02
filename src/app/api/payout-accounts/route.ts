import { NextRequest } from "next/server";
import { z } from "zod";
import { getAuthenticatedUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { err, ok, zodErr } from "@/lib/api-response";
import { checkRateLimit } from "@/lib/rate-limit";
import { verifyBankAccountInquiry } from "@/lib/payment-gateway";
import { isBlacklisted } from "@/lib/tx-code";
import { CreatePayoutAccountSchema } from "@/types/escrow";

export async function GET() {
  const auth = await getAuthenticatedUser();
  if (!auth) {
    return err("UNAUTHORIZED", "Silakan login terlebih dahulu", 401);
  }

  const admin = createAdminClient();
  const { data, error } = await admin
    .from("payout_accounts")
    .select("*")
    .eq("user_id", auth.userId)
    .order("is_default", { ascending: false })
    .order("created_at", { ascending: false });

  if (error) {
    return err("INTERNAL_ERROR", "Gagal mengambil daftar rekening", 500);
  }

  return ok({ accounts: data ?? [] });
}

export async function POST(request: NextRequest) {
  const auth = await getAuthenticatedUser();
  if (!auth) {
    return err("UNAUTHORIZED", "Silakan login terlebih dahulu", 401);
  }
  if (auth.isBanned) {
    return err("FORBIDDEN", "Akun Anda sedang dibatasi", 403);
  }

  const rl = await checkRateLimit(`payout:add:${auth.userId}`, 15, 60);
  if (!rl.success) {
    return err("RATE_LIMITED", "Terlalu banyak permintaan. Coba lagi nanti.", 429);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return err("VALIDATION_ERROR", "Body JSON tidak valid", 400);
  }

  const parsed = CreatePayoutAccountSchema.safeParse(body);
  if (!parsed.success) {
    return zodErr(parsed.error);
  }

  const admin = createAdminClient();

  const bl = await isBlacklisted(admin, [
    { type: "BANK_ACCOUNT", value: parsed.data.accountNumber },
  ]);
  if (bl.blocked) {
    return err(
      "BLACKLISTED",
      "Nomor rekening ini diblokir oleh sistem keamanan Rekberin",
      403
    );
  }

  const inquiry = await verifyBankAccountInquiry({
    bankCode: parsed.data.bankCode,
    accountNumber: parsed.data.accountNumber,
  });
  if (!inquiry.valid) {
    return err(
      "VALIDATION_ERROR",
      inquiry.reason ?? "Format nomor rekening/e-wallet tidak valid",
      400
    );
  }

  if (parsed.data.isDefault) {
    await admin
      .from("payout_accounts")
      .update({ is_default: false })
      .eq("user_id", auth.userId);
  }

  const { data, error } = await admin
    .from("payout_accounts")
    .insert({
      user_id: auth.userId,
      bank_code: parsed.data.bankCode.toUpperCase(),
      account_number: parsed.data.accountNumber,
      account_holder: parsed.data.accountHolder,
      is_default: parsed.data.isDefault,
    })
    .select("*")
    .single();

  if (error) {
    if (error.code === "23505") {
      return err("VALIDATION_ERROR", "Rekening ini sudah terdaftar", 400);
    }
    return err("INTERNAL_ERROR", "Gagal menyimpan rekening pencairan", 500);
  }

  return ok({ account: data }, 201);
}

const DeleteSchema = z.object({
  id: z.string().uuid("ID rekening tidak valid"),
});

export async function PATCH(request: NextRequest) {
  const auth = await getAuthenticatedUser();
  if (!auth) {
    return err("UNAUTHORIZED", "Silakan login terlebih dahulu", 401);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return err("VALIDATION_ERROR", "Body JSON tidak valid", 400);
  }

  const parsed = DeleteSchema.safeParse(body);
  if (!parsed.success) {
    return zodErr(parsed.error);
  }

  const admin = createAdminClient();
  const { data: target } = await admin
    .from("payout_accounts")
    .select("id")
    .eq("id", parsed.data.id)
    .eq("user_id", auth.userId)
    .maybeSingle();

  if (!target) {
    return err("NOT_FOUND", "Rekening tidak ditemukan", 404);
  }

  await admin
    .from("payout_accounts")
    .update({ is_default: false })
    .eq("user_id", auth.userId);

  const { data: updated, error } = await admin
    .from("payout_accounts")
    .update({ is_default: true })
    .eq("id", parsed.data.id)
    .eq("user_id", auth.userId)
    .select("*")
    .single();

  if (error || !updated) {
    return err("INTERNAL_ERROR", "Gagal mengubah rekening utama", 500);
  }

  return ok({ account: updated });
}

export async function DELETE(request: NextRequest) {
  const auth = await getAuthenticatedUser();
  if (!auth) {
    return err("UNAUTHORIZED", "Silakan login terlebih dahulu", 401);
  }

  const idParam = request.nextUrl.searchParams.get("id");
  const parsed = DeleteSchema.safeParse({ id: idParam });
  if (!parsed.success) {
    return zodErr(parsed.error);
  }

  const admin = createAdminClient();
  const { error } = await admin
    .from("payout_accounts")
    .delete()
    .eq("id", parsed.data.id)
    .eq("user_id", auth.userId);

  if (error) {
    return err(
      "INVALID_STATE",
      "Rekening tidak dapat dihapus karena sedang digunakan di transaksi",
      409
    );
  }

  return ok({ deleted: true });
}
