import { NextRequest } from "next/server";
import { z } from "zod";
import { getAuthenticatedUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { err, ok, zodErr } from "@/lib/api-response";
import { checkRateLimit } from "@/lib/rate-limit";

const ToggleBanSchema = z.object({
  userId: z.string().uuid("ID user tidak valid"),
  isBanned: z.boolean(),
});

export async function PATCH(request: NextRequest) {
  const auth = await getAuthenticatedUser();
  if (!auth) return err("UNAUTHORIZED", "Silakan login terlebih dahulu", 401);
  if (auth.role !== "ADMIN") return err("FORBIDDEN", "Akses khusus Admin", 403);

  const rl = await checkRateLimit(`admin:ban:${auth.userId}`, 30, 60);
  if (!rl.success) return err("RATE_LIMITED", "Terlalu banyak permintaan", 429);

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return err("VALIDATION_ERROR", "Body JSON tidak valid", 400);
  }

  const parsed = ToggleBanSchema.safeParse(body);
  if (!parsed.success) return zodErr(parsed.error);

  if (parsed.data.userId === auth.userId) {
    return err("VALIDATION_ERROR", "Admin tidak dapat memblokir akun sendiri", 400);
  }

  const admin = createAdminClient();
  const { data, error } = await admin
    .from("users")
    .update({
      is_banned: parsed.data.isBanned,
      updated_at: new Date().toISOString(),
    })
    .eq("id", parsed.data.userId)
    .select("id, email, full_name, role, is_banned")
    .single();

  if (error || !data) {
    return err("NOT_FOUND", "User tidak ditemukan", 404);
  }

  return ok({ user: data });
}
