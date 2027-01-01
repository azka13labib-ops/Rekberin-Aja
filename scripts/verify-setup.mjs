import fs from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";

function loadEnvLocal() {
  const envPath = path.resolve(process.cwd(), ".env.local");
  if (!fs.existsSync(envPath)) {
    console.error("ERROR: .env.local belum ditemukan.");
    process.exit(1);
  }
  const lines = fs.readFileSync(envPath, "utf8").split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eqIdx = trimmed.indexOf("=");
    if (eqIdx === -1) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    const val = trimmed.slice(eqIdx + 1).trim();
    if (!process.env[key]) {
      process.env[key] = val;
    }
  }
}

async function main() {
  loadEnvLocal();

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const cronSecret = process.env.CRON_SECRET;

  if (
    !url ||
    url.includes("your-project") ||
    !anonKey ||
    anonKey.includes("your-anon-key") ||
    !serviceKey ||
    serviceKey.includes("your-service-role-key")
  ) {
    console.error(
      "ERROR: Isi NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY, dan SUPABASE_SERVICE_ROLE_KEY di .env.local terlebih dahulu."
    );
    process.exit(1);
  }

  if (!cronSecret || cronSecret.length < 16) {
    console.error("ERROR: CRON_SECRET di .env.local belum valid.");
    process.exit(1);
  }

  const admin = createClient(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const requiredTables = [
    "users",
    "payout_accounts",
    "blacklisted_accounts",
    "transactions",
    "ledger_accounts",
    "ledger_entries",
    "transaction_messages",
    "disputes",
  ];

  for (const table of requiredTables) {
    const { error } = await admin.from(table).select("id").limit(1);
    if (error) {
      console.error(`ERROR: Tabel '${table}' belum siap:`, error.message);
      process.exit(1);
    }
  }

  const { data: accounts, error: accErr } = await admin
    .from("ledger_accounts")
    .select("code");

  if (accErr || !accounts || accounts.length < 3) {
    console.error("ERROR: Seed ledger_accounts (PG_CLEARING, ESCROW_POOL, PLATFORM_FEE) belum lengkap.");
    process.exit(1);
  }

  console.log("OK: Koneksi Supabase berhasil, seluruh 8 tabel & ledger_accounts siap.");
}

main().catch((err) => {
  console.error("Unexpected error:", err);
  process.exit(1);
});
