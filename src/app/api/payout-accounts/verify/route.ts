import { NextRequest } from "next/server";
import { z } from "zod";
import { getAuthenticatedUser } from "@/lib/auth";
import { err, ok, zodErr } from "@/lib/api-response";
import { checkRateLimit } from "@/lib/rate-limit";
import { verifyBankAccountInquiry } from "@/lib/payment-gateway";

const InquirySchema = z.object({
  bankCode: z.string().trim().min(2).max(20),
  accountNumber: z
    .string()
    .trim()
    .regex(/^[0-9]{5,25}$/, "Nomor rekening/e-wallet harus 5–25 digit angka"),
});

export async function POST(request: NextRequest) {
  const auth = await getAuthenticatedUser();
  if (!auth) {
    return err("UNAUTHORIZED", "Silakan login terlebih dahulu", 401);
  }

  const rl = await checkRateLimit(`payout:verify:${auth.userId}`, 20, 60);
  if (!rl.success) {
    return err("RATE_LIMITED", "Terlalu banyak permintaan. Coba lagi nanti.", 429);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return err("VALIDATION_ERROR", "Body JSON tidak valid", 400);
  }

  const parsed = InquirySchema.safeParse(body);
  if (!parsed.success) {
    return zodErr(parsed.error);
  }

  const result = await verifyBankAccountInquiry(parsed.data);
  if (!result.valid) {
    return err("VALIDATION_ERROR", result.reason ?? "Rekening tidak valid", 400);
  }

  return ok(result);
}
