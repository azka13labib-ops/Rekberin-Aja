# PRD: RekberFlow (Platform Rekber & Midman Otomatis)

| Metadata | Detail |
| :--- | :--- |
| **Versi Dokumen** | `v2.0 (Industry Standard Multi-Doc Pack)` |
| **Status** | `Approved for MVP Development (Sandbox Phase)` |
| **Owner** | Product & Engineering |
| **Target Rilis MVP** | 3 Minggu (Web App Fullstack + Payment Gateway Sandbox) |
| **Dokumen Pendukung** | `docs/01-product/*`, `docs/02-engineering/*`, `docs/03-security-qa/*`, `docs/04-delivery/*` |

---

## 1. Ringkasan & Tujuan

### Latar Belakang / Masalah
Transaksi jual-beli akun game (*Roblox, Mobile Legends, Valorant, Genshin Impact*), item *in-game*, dan jasa daring di Indonesia masih didominasi oleh rekber/midman (MC) manual di WhatsApp, Facebook, dan Discord. Model manual memiliki lima titik kegagalan kritis:
1. **Verifikasi lambat & tidak 24/7:** Pembeli yang mentransfer dana di luar jam aktif harus menunggu admin mengecek mutasi bank secara manual.
2. **Maraknya akun admin kloningan (*impersonation scam*):** Penipu meniru nama dan foto profil MC terkenal untuk menipu korban.
3. **Barang bukti rapuh:** Pada chat biasa, pihak nakal dapat menghapus pesan (*delete for everyone*) atau mengubah kesepakatan sebelum sengketa diperiksa.
4. **Risiko *Buyer Ghosting*:** Pembeli yang sudah menerima akun dan mengganti email lupa atau sengaja tidak mengonfirmasi *"Done"*, sehingga dana penjual menggantung.
5. **Risiko *Hackback (HB)*:** Pembeli pemula sering langsung mencairkan dana sebelum mengganti email utama, mematikan 2FA lama, dan mengeluarkan seluruh sesi perangkat penjual.

### Tujuan Produk (Terukur)
Membangun platform rekber berbasis tautan (*link-based escrow web app*) bernama **RekberFlow** dengan standar *fintech*:
- Memangkas waktu verifikasi pembayaran dari 15–60 menit (manual) menjadi **< 5 detik** via *webhook* Payment Gateway.
- Menjamin integritas pencatatan uang melalui **Double-Entry Ledger** dengan **0 insiden *double payout*** dan **selisih rekonsiliasi Rp0**.
- Mengamankan barang bukti melalui **Immutable Audit Log** di *Transaction Room* (pesan & lampiran mustahil diedit/dihapus).
- Mencapai minimal **95% transaksi normal selesai otomatis** sehingga Admin hanya menangani kasus sengketa (*dispute*).

### Target Pengguna & Peran
| Peran | Profil Utama | Kebutuhan Inti |
| :--- | :--- | :--- |
| **Seller (Penjual)** | Pedagang akun game, joki, kreator aset digital, *freelancer* | Buat *link* transaksi < 60 detik, kepastian dana sudah diamankan sebelum serah terima, dan proteksi anti-*ghosting*. |
| **Buyer (Pembeli)** | Gamer / klien jasa yang bertransaksi dengan orang asing di medsos | Bayar instan via QRIS/VA tanpa instal aplikasi, panduan *checklist* amankan akun sebelum klik *Done*, dan tombol komplain. |
| **Admin / Mediator** | Pemilik platform / moderator resmi | Antrean sengketa objektif berbasis bukti terkunci, eksekusi *Release/Refund* atomik, monitor *payout* gagal, dan blokir rekening penipu. |

---

## 2. Cakupan (Scope — MoSCoW)

### Must-Have (Wajib Rilis MVP v1.0)
- **M1 — Autentikasi & Profil Pencairan:** Daftar/login via Supabase Auth dan manajemen `payout_accounts` (rekening bank/e-wallet).
- **M2 — Pembuatan Room Transaksi Berbasis Link:** Input judul, deskripsi, nominal (min. Rp50.000), penanggung biaya (`BUYER`, `SELLER`, `SPLIT`), dan mode pencairan (`INSTANT_ON_DONE` / `HOLD_GARANSI`) dengan URL unik `/tx/RF-XXXXXX`.
- **M3 — Payment Checkout & Webhook Otomatis:** Integrasi QRIS & Virtual Account (Sandbox Midtrans/Xendit) beserta verifikasi *signature* kriptografis dan *idempotency*.
- **M4 — Strict State Machine & Double-Entry Ledger:** Transisi status ketat dengan *pessimistic row locking* (`SELECT ... FOR UPDATE`) serta jurnal Debit/Kredit *append-only*.
- **M5 — Transaction Room & Immutable Chat:** Ruang obrolan *real-time* antar Buyer, Seller, dan log sistem lengkap dengan unggah bukti gambar/PDF (maks. 5 MB) yang tidak dapat diedit/dihapus.
- **M6 — Checklist Serah Terima Wajib & Tombol Done:** Tombol **Done & Cairkan** di sisi Buyer terkunci sampai 3 butir *checklist* keamanan akun dicentang.
- **M7 — Auto-Release Anti-Ghosting & Auto-Expire:** *Cron job* otomatis yang mencairkan dana jika Buyer diam melewati batas waktu (default 24 jam setelah `DELIVERED`), dan membatalkan transaksi `PENDING_PAYMENT` lewat 2 jam.
- **M8 — Sistem Dispute & Admin Center (`/admin`):** Pembukaan komplain dari `FUNDED`/`DELIVERED` yang membekukan *timer*, antrean mediasi Admin, eksekusi `Force Release` / `Force Refund` dengan `admin_notes` >= 20 karakter, serta monitor `PAYOUT_FAILED`.
- **M9 — Blacklist Engine:** Pemblokiran permanen lintas akun berdasarkan nomor rekening/e-wallet, nomor HP, atau email penipu.

### Should-Have (Pendukung Penting)
- **S1 — Mode Hold Garansi Anti-HB:** Opsi durasi jeda pengamanan (6, 12, atau 24 jam) yang disepakati di awal.
- **S2 — Real-Time Admin Alert:** Notifikasi instan ke Webhook Discord/Telegram saat terjadi *Dispute* baru atau *Disbursement* gagal.
- **S3 — Rate Limiting Berbasis Redis:** Pembatasan permintaan via Upstash Redis pada endpoint transaksi, pencairan, dan *dispute*.
- **S4 — Riwayat & Ringkasan Transaksi:** Daftar seluruh transaksi aktif & selesai per pengguna.

### Non-Goals / Out-of-Scope (v1.0)
- **NG1 — Saldo Mengendap / E-Wallet Open-Loop:** Pengguna tidak dapat menaruh saldo bebas atau transfer P2P di luar transaksi (menghindari regulasi izin PJP Bank Indonesia).
- **NG2 — Aplikasi Mobile Native (Play Store / App Store):** Dijadwalkan pada Fase 3 setelah validasi versi Web.
- **NG3 — Marketplace / Katalog Publik:** Fokus pada transaksi yang kesepakatannya sudah terjadi di luar platform.
- **NG4 — Pelacakan Resi Kurir Fisik & Multi-Level Moderator:** Tidak ada integrasi kurir fisik; peran admin 1 level (`ADMIN`).

---

## 3. User Stories & Alur Utama
*(Detail Acceptance Criteria Gherkin & diagram sekuens Mermaid ada di `docs/01-product/01-USER_STORIES_AND_FLOWS.md`.)*

- Sebagai **Seller**, saya ingin membuat *link* transaksi rekber dengan pilihan penanggung biaya admin, agar saya bisa langsung mengirimnya ke calon pembeli di Discord/WhatsApp tanpa menunggu admin manual.
- Sebagai **Buyer**, saya ingin membayar lewat QRIS/VA berverifikasi instan dan mengikuti *checklist* keamanan akun sebelum menekan **Done**, agar terhindar dari penipuan dan *hackback*.
- Sebagai **Seller**, saya ingin dana tetap cair otomatis jika Buyer menghilang melewati batas waktu pengecekan, agar dana tidak menggantung selamanya.
- Sebagai **Buyer atau Seller**, saya ingin mengajukan **Komplain / Dispute** di ruang bukti terkunci, agar Admin menilai secara objektif tanpa manipulasi chat.
- Sebagai **Admin**, saya ingin memutus sengketa dari satu dashboard dan memblokir rekening penipu permanen, agar operasional ringan dan aman.

**User flow singkat (Happy Path):**
`Seller Buat Room (/tx/RF-XXXX)` -> `Buyer Gabung & Bayar QRIS/VA` -> `Webhook PG Ubah ke FUNDED + Jurnal Masuk` -> `Seller Kirim Akun & Klik Tandai Dikirim (DELIVERED + Timer 24 Jam)` -> `Buyer Amankan Akun, Centang Checklist, Klik Done` -> `RPC Lock + Jurnal Keluar + Disbursement ke Seller (COMPLETED)`.

---

## 4. Persyaratan Fungsional
*(Detail JSON & kode error ada di `docs/02-engineering/04-API_CONTRACTS.md`.)*

- [ ] **FR-01 Pembuatan Room & Biaya:** Nominal Rp50.000–Rp100.000.000 (`BIGINT`). Biaya admin dihitung ulang di server sesuai tabel tier. Error HTTP `400` (input tidak valid) atau `403` (masuk `blacklisted_accounts`).
- [ ] **FR-02 Join Room & Pemisahan Pihak:** Pembeli wajib login sebelum membayar. Menolak HTTP `400` (`SAME_PARTY`) jika `buyer_id === seller_id`, dan `409` (`ROOM_OCCUPIED`) jika room sudah terisi.
- [ ] **FR-03 Verifikasi Webhook PG:** Wajib verifikasi *signature* dengan `timingSafeEqual`. Sukses memanggil RPC `mark_transaction_funded_with_lock`. Signature salah -> HTTP `401`; *retry* duplikat -> HTTP `200` idempotent.
- [ ] **FR-04 Ruang Transaksi Immutable:** Akses baca/tulis chat hanya untuk `seller_id`, `buyer_id`, dan `ADMIN` saat `FUNDED`/`DELIVERED`/`DISPUTED`. Tidak ada edit/hapus pesan; lampiran maks. 5 MB (`jpg/png/webp/pdf`).
- [ ] **FR-05 Penyerahan Akun:** Hanya Seller yang dapat memanggil `/deliver` dari status `FUNDED` -> status jadi `DELIVERED` & `auto_release_at = NOW() + 24 jam`.
- [ ] **FR-06 Done, Auto-Release & Pencairan:** Buyer wajib kirim `checklistConfirmed: true` + `idempotencyKey` (UUID v4). Eksekusi via RPC `complete_transaction_with_lock` (`SELECT ... FOR UPDATE`). Klik ganda -> HTTP `409`. Gagal PG -> `payout_status = FAILED` + *alert* Admin.
- [ ] **FR-07 Dispute & Resolusi Admin:** Valid dari `FUNDED`/`DELIVERED` (alasan >= 10 char), membekukan `auto_release_at`. Resolusi khusus `ADMIN` dengan `admin_notes >= 20 char` + opsi blokir `blacklisted_accounts`.

---

## 5. Persyaratan Non-Fungsional & Teknis
- **Performa:** API reguler < 500 ms (p95); *webhook* ke `FUNDED` < 2 detik; *realtime chat* < 300 ms; *cron auto-release* tiap 10 menit.
- **Keamanan:** Supabase Auth (JWT) + RLS + RBAC server-side; 2FA wajib `ADMIN` sebelum *go-live*; trigger PostgreSQL *immutability*; HTTPS/TLS; *rate limit* Upstash Redis (10 req/mnt pada endpoint transaksi/pencairan).
- **Stack:** Next.js 15 App Router (TypeScript Strict) + Tailwind CSS v4 (Vercel), Supabase (PostgreSQL, Auth, Realtime, Storage), Upstash Redis, Vercel Cron, Midtrans/Xendit Sandbox.
- **Skema data inti:** 8 tabel (`users`, `payout_accounts`, `blacklisted_accounts`, `transactions`, `ledger_accounts`, `ledger_entries`, `transaction_messages`, `disputes`) + 3 RPC atomik. Lihat `docs/02-engineering/02-DATABASE_AND_ERD.md`.

---

## 6. Metrik Keberhasilan (KPI)
- **0 insiden** *double payout* atau saldo minus pada seluruh uji konkurensi.
- **Rp0 selisih** pada query rekonsiliasi *double-entry ledger* harian.
- **< 60 detik** waktu pembuatan room hingga *link* siap dibagikan; **< 5 detik** verifikasi pembayaran via *webhook*.
- **>= 95%** transaksi normal selesai otomatis tanpa intervensi Admin.
- **>= 99%** eksekusi pencairan dana sukses pada percobaan pertama.

---

## 7. Asumsi, Risiko & Pertanyaan Terbuka
- **Asumsi & batasan:** MVP berjalan 100% di *free tier* & Sandbox PG (Rp0). Sebelum *go-live* uang asli wajib migrasi ke VPS produksi + legalitas minimal **PT Perorangan** (AHU) & **PSE Komdigi** untuk membuka API *Disbursement* produksi.
- **Risiko & mitigasi:** *Hackback* (*checklist* wajib + mode *Hold* + *Blacklist*); salah nomor rekening (*Account Inquiry* Fase 2 + *Retry Disbursement*); spam room (*rate limit* + *auto-expire* 2 jam).
- **Pertanyaan terbuka:**
  1. Kunci model tarif v1.0: **All-in Tiered** atau **Pass-Through**?
  2. Payment Gateway utama tahap pertama: **Midtrans** atau **Xendit**?
  3. Durasi default *Auto-Release*: **12 jam**, **24 jam**, atau **48 jam**?
  4. Saat mode *Hold* aktif, apakah Buyer tetap boleh klik **Done** lebih cepat secara manual?
