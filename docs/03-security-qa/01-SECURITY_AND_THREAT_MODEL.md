# Model Keamanan & Threat Modeling (STRIDE) — RekberFlow

| Kategori | Skenario Ancaman | Dampak | Kontrol & Mitigasi |
| :--- | :--- | :--- | :--- |
| **Spoofing** | Kirim *fake webhook* `settlement` palsu ke `/api/webhooks/pg` tanpa transfer uang. | Kritis | Verifikasi wajib `SHA-512(order_id + status_code + gross_amount + ServerKey)` via `crypto.timingSafeEqual` + pencocokan nominal tepat. |
| **Tampering** | Penipu menghapus/mengedit pesan data akun di *room chat* sebelum sengketa diperiksa. | Tinggi | Tidak ada API edit/hapus pesan **dan** trigger `trg_messages_immutable` memblokir mutasi di PostgreSQL. |
| **Tampering** | User memodifikasi payload agar `admin_fee = 0` atau nominal kecil. | Kritis | Server menghitung ulang seluruh angka dari `itemAmount` memakai `calculateEscrowBreakdown()`. |
| **Repudiation** | Pihak transaksi menyangkal waktu kirim atau keputusan mediasi. | Tinggi | *Immutable system log* bertimestamp server + `admin_notes >= 20 char`, `resolved_by`, `resolved_at`. |
| **Info Disclosure** | Orang luar menebak URL `/tx/RF-XXXX` untuk mengintip password akun di chat. | Kritis | RLS membatasi baca `transaction_messages` hanya untuk `seller_id`, `buyer_id`, dan `ADMIN`; bucket bukti bersifat *private*. |
| **DoS / Abuse** | Spam `POST /api/tx` untuk menghabiskan kuota PG. | Sedang | Upstash Redis *Sliding Window Rate Limiter* (10 req/mnt) + *auto-expire* 2 jam. |
| **Privilege Escalation** | User biasa menembak `/api/admin/disputes/:id/resolve`. | Kritis | Pengecekan `role === 'ADMIN'` di middleware **dan** di dalam setiap API Route server. |
| **Race Condition** | Klik ganda tombol **Done** (atau tabrakan dengan *cron*) memicu *double payout*. | Kritis | RPC `SELECT ... FOR UPDATE` + `UNIQUE` pada `payout_reference_id` & `ledger_entries.idempotency_key`. |

## Security Headers & Secrets
- `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`.
- Kunci rahasia (`SUPABASE_SERVICE_ROLE_KEY`, `PG_SERVER_KEY`, `CRON_SECRET`) hanya hidup di *server environment*, tidak pernah berawalan `NEXT_PUBLIC_`.
- Akun `ADMIN` wajib mengaktifkan 2FA sebelum *go-live* uang asli.
