import crypto from "crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { BlacklistIdentifierType } from "@/types/escrow";

const ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";

/**
 * Menghasilkan kode room unik berformat RF-XXXXXX (6 karakter alfanumerik tanpa karakter ambigu 0/O/1/I).
 */
export function generateTxCode(): string {
  const bytes = crypto.randomBytes(6);
  let code = "";
  for (let i = 0; i < 6; i++) {
    const byte = bytes[i] ?? 0;
    code += ALPHABET[byte % ALPHABET.length];
  }
  return `RF-${code}`;
}

/**
 * Normalisasi pengenal blacklist: lowercase + hapus spasi & tanda hubung.
 */
export function normalizeIdentifier(value: string): string {
  return value.trim().toLowerCase().replace(/[\s-]+/g, "");
}

export async function isBlacklisted(
  adminClient: SupabaseClient,
  targets: Array<{ type: BlacklistIdentifierType; value?: string | null }>
): Promise<{ blocked: boolean; reason?: string }> {
  const normalizedValues = targets
    .filter((t) => Boolean(t.value))
    .map((t) => normalizeIdentifier(t.value!));

  if (normalizedValues.length === 0) {
    return { blocked: false };
  }

  const { data, error } = await adminClient
    .from("blacklisted_accounts")
    .select("identifier_type, identifier_value, reason")
    .in("identifier_value", normalizedValues)
    .limit(1);

  if (error || !data || data.length === 0) {
    return { blocked: false };
  }

  return {
    blocked: true,
    reason: data[0]?.reason ?? "Akun atau rekening terdaftar dalam blacklist",
  };
}
