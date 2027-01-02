import { NextRequest } from "next/server";
import { z } from "zod";
import { getAuthenticatedUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { err, ok, zodErr } from "@/lib/api-response";
import { checkRateLimit } from "@/lib/rate-limit";
import { normalizeIdentifier } from "@/lib/tx-code";
import { BLACKLIST_IDENTIFIER_TYPES } from "@/types/escrow";

const AddBlacklistSchema = z.object({
  identifierType: z.enum(BLACKLIST_IDENTIFIER_TYPES),
  identifierValue: z.string().trim().min(3, "Pengenal minimal 3 karakter"),
  reason: z.string().trim().min(5, "Alasan minimal 5 karakter").max(500),
});

export async function POST(request: NextRequest) {
  const auth = await getAuthenticatedUser();
  if (!auth) return err("UNAUTHORIZED", "Silakan login terlebih dahulu", 401);
  if (auth.role !== "ADMIN") return err("FORBIDDEN", "Akses khusus Admin", 403);

  const rl = await checkRateLimit(`admin:bl:${auth.userId}`, 30, 60);
  if (!rl.success) return err("RATE_LIMITED", "Terlalu banyak permintaan", 429);

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return err("VALIDATION_ERROR", "Body JSON tidak valid", 400);
  }

  const parsed = AddBlacklistSchema.safeParse(body);
  if (!parsed.success) return zodErr(parsed.error);

  const admin = createAdminClient();
  const normalized = normalizeIdentifier(parsed.data.identifierValue);

  const { data, error } = await admin
    .from("blacklisted_accounts")
    .upsert(
      {
        identifier_type: parsed.data.identifierType,
        identifier_value: normalized,
        reason: parsed.data.reason,
        created_by: auth.userId,
      },
      { onConflict: "identifier_value" }
    )
    .select("*")
    .single();

  if (error || !data) {
    return err("INTERNAL_ERROR", "Gagal menyimpan data blacklist", 500);
  }

  return ok({ item: data }, 201);
}

const DeleteSchema = z.object({
  id: z.string().uuid("ID blacklist tidak valid"),
});

export async function DELETE(request: NextRequest) {
  const auth = await getAuthenticatedUser();
  if (!auth) return err("UNAUTHORIZED", "Silakan login terlebih dahulu", 401);
  if (auth.role !== "ADMIN") return err("FORBIDDEN", "Akses khusus Admin", 403);

  const idParam = request.nextUrl.searchParams.get("id");
  const parsed = DeleteSchema.safeParse({ id: idParam });
  if (!parsed.success) return zodErr(parsed.error);

  const admin = createAdminClient();
  const { error } = await admin
    .from("blacklisted_accounts")
    .delete()
    .eq("id", parsed.data.id);

  if (error) {
    return err("INTERNAL_ERROR", "Gagal menghapus entri blacklist", 500);
  }

  return ok({ deleted: true });
}
