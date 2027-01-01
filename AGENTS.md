# Engineering Guardrails & AI Agent Instructions — RekberFlow

Dokumen ini adalah aturan mutlak (*source of truth*) bagi setiap developer maupun AI Coding Assistant di VS Code. Sebelum mengubah kode yang menyentuh uang, status transaksi, atau autentikasi, wajib membaca dokumen terkait di folder `docs/`.

## 1. Peta Referensi Wajib
- Aturan biaya, limit, & *dispute*: `docs/01-product/02-BUSINESS_RULES.md`
- Skema tabel, trigger, RLS, & RPC: `docs/02-engineering/02-DATABASE_AND_ERD.md`
- Jurnal akuntansi & rekonsiliasi: `docs/02-engineering/03-LEDGER_ACCOUNTING.md`
- Kontrak payload JSON & kode error API: `docs/02-engineering/04-API_CONTRACTS.md`
- Wireframe & state tampilan UI: `docs/01-product/03-UI_UX_SPEC.md`

## 2. Invariant Finansial (DILARANG KERAS DILANGGAR)
1. **No Floating-Point Money:** Seluruh nominal Rupiah wajib bilangan bulat (`BIGINT` di PostgreSQL, `number` tervalidasi `Number.isSafeInteger` / `z.number().int()` di TypeScript). Tidak ada desimal.
2. **Balanced Double-Entry Ledger:** Setiap perpindahan uang (`FUNDED`, `COMPLETED`, `REFUNDED`) wajib menulis pasangan `DEBIT` dan `CREDIT` di `ledger_entries` dengan `SUM(DEBIT) === SUM(CREDIT)`. Dilarang menyimpan saldo hanya dalam satu kolom `balance` yang di-`UPDATE`.
3. **Strict Immutability:** Dilarang menulis query `UPDATE` atau `DELETE` pada `ledger_entries` dan `transaction_messages` (juga diblokir trigger database).
4. **Atomic Row Locking:** Semua transisi finansial wajib melalui PostgreSQL RPC dengan `SELECT ... FOR UPDATE` dan `idempotency_key` unik agar kebal *race condition* & *double payout*.
5. **Server-Side Authority:** Nilai `admin_fee`, `buyer_total`, `seller_net`, dan `auto_release_at` wajib dihitung ulang di server. Jangan pernah memercayai angka kalkulasi dari client.

## 3. Aturan Keamanan & Kode
- Validasi semua payload HTTP menggunakan **Zod**.
- Tolak transaksi jika `seller_id === buyer_id` atau pihak/rekening terkait masuk `blacklisted_accounts`.
- Semua endpoint `/api/admin/*` wajib memverifikasi `role === 'ADMIN'` di sisi server (bukan hanya di UI).
- Semua endpoint `/api/cron/*` wajib memverifikasi header `Authorization: Bearer <CRON_SECRET>`.
- Gunakan `pnpm` sebagai package manager dan TypeScript `strict: true`.
- Dilarang mengekspos `SUPABASE_SERVICE_ROLE_KEY`, `PG_SERVER_KEY`, atau `CRON_SECRET` ke client (`NEXT_PUBLIC_*`).
