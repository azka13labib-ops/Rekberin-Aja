import { NextRequest } from "next/server";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { err, ok, zodErr } from "@/lib/api-response";
import { checkRateLimit } from "@/lib/rate-limit";

const RegisterSchema = z.object({
  email: z.string().trim().email("Format email tidak valid"),
  password: z.string().min(6, "Kata sandi minimal 6 karakter").max(100),
  fullName: z.string().trim().min(2, "Nama minimal 2 karakter").max(100),
});

export async function POST(request: NextRequest) {
  const ip = request.headers.get("x-forwarded-for") ?? "local";
  const rl = await checkRateLimit(`auth:register:${ip}`, 10, 60);
  if (!rl.success) {
    return err("RATE_LIMITED", "Terlalu banyak percobaan daftar. Tunggu sebentar.", 429);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return err("VALIDATION_ERROR", "Body JSON tidak valid", 400);
  }

  const parsed = RegisterSchema.safeParse(body);
  if (!parsed.success) {
    return zodErr(parsed.error);
  }

  const admin = createAdminClient();
  const { data, error } = await admin.auth.admin.createUser({
    email: parsed.data.email,
    password: parsed.data.password,
    email_confirm: true,
    user_metadata: { full_name: parsed.data.fullName },
  });

  if (error) {
    if (error.message.toLowerCase().includes("already")) {
      return err("VALIDATION_ERROR", "Email ini sudah terdaftar. Silakan masuk.", 400);
    }
    return err("INTERNAL_ERROR", error.message, 500);
  }

  return ok({ userId: data.user?.id }, 201);
}
