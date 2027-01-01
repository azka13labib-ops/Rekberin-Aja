// setup-docs.mjs — Generator Struktur Folder & Dokumentasi Standar Industri (RekberFlow)
// Jalankan di terminal VS Code: node setup-docs.mjs

import fs from "node:fs";
import path from "node:path";

const md = (raw) =>
  raw
    .replaceAll("~~~", "\x60\x60\x60")
    .replaceAll("@@", "\x60")
    .trimStart();

const files = {
  // ===========================================================================
  // ROOT: README.md & AGENTS.md
  // ===========================================================================
  "README.md": md(`
# RekberFlow — Master Product & Engineering Documentation Pack

Direktori ini berisi paket spesifikasi lengkap standar industri untuk **RekberFlow** (*Automated Link-Based Escrow / Rekber & Midman Otomatis*). Disusun secara modular agar mudah dibaca oleh Product, Frontend/Backend Engineer, QA, maupun AI Coding Assistant di VS Code.

## Struktur Folder & Navigasi Dokumen

~~~text
rekberflow/
├── README.md                                   # Panduan navigasi dokumentasi (file ini)
├── AGENTS.md                                   # Guardrail wajib untuk developer & AI Coding Assistant
└── docs/
    ├── 00-overview/
    │   ├── 01-PRD.md                           # Master Product Requirements Document (7 bagian standar)
    │   └── 02-GLOSSARY.md                      # Kamus istilah fintech, escrow, akuntansi, & game trading
    ├── 01-product/
    │   ├── 01-USER_STORIES_AND_FLOWS.md        # User Stories (Gherkin AC) & Mermaid Sequence Flows
    │   ├── 02-BUSINESS_RULES.md                # Tarif all-in, split fee, limit, hold anti-HB, SLA, & legalitas
    │   └── 03-UI_UX_SPEC.md                    # Wireframe teks, matriks state layar, checklist, & error states
    ├── 02-engineering/
    │   ├── 01-SYSTEM_ARCHITECTURE.md           # Topologi cloud, strict state machine, concurrency, & cron
    │   ├── 02-DATABASE_AND_ERD.md              # ERD Mermaid, data dictionary, index, trigger, RLS, & RPC
    │   ├── 03-LEDGER_ACCOUNTING.md             # Double-entry bookkeeping, T-accounts, & query rekonsiliasi
    │   └── 04-API_CONTRACTS.md                 # Kontrak REST API lengkap (JSON, auth, rate limit, error codes)
    ├── 03-security-qa/
    │   ├── 01-SECURITY_AND_THREAT_MODEL.md     # Threat model STRIDE, anti-double-payout, HMAC, & blacklist
    │   └── 02-QA_TEST_PLAN.md                  # 13 kasus uji unit, integrasi, concurrency, & UAT E2E
    └── 04-delivery/
        ├── 01-ROADMAP_AND_MILESTONES.md        # Rencana eksekusi 3 fase, WBS mingguan, & Definition of Done
        └── 02-OPS_AND_DISPUTE_RUNBOOK.md       # SOP mediasi sengketa akun game, retry payout, & incident response
~~~

## Rekomendasi di VS Code
1. Instal ekstensi **Markdown Preview Mermaid Support** agar seluruh diagram (@@sequenceDiagram@@, @@stateDiagram@@, @@erDiagram@@) langsung ter-render.
2. Saat memakai AI coding assistant, referensikan dokumen spesifik per tugas (misal @@AGENTS.md@@ + @@docs/02-engineering/04-API_CONTRACTS.md@@ saat menulis API Route).
`),

  "AGENTS.md": md(`
# Engineering Guardrails & AI Agent Instructions — RekberFlow

Dokumen ini adalah aturan mutlak (*source of truth*) bagi setiap developer maupun AI Coding Assistant di VS Code. Sebelum mengubah kode yang menyentuh uang, status transaksi, atau autentikasi, wajib membaca dokumen terkait di folder @@docs/@@.

## 1. Peta Referensi Wajib
- Aturan biaya, limit, & *dispute*: @@docs/01-product/02-BUSINESS_RULES.md@@
- Skema tabel, trigger, RLS, & RPC: @@docs/02-engineering/02-DATABASE_AND_ERD.md@@
- Jurnal akuntansi & rekonsiliasi: @@docs/02-engineering/03-LEDGER_ACCOUNTING.md@@
- Kontrak payload JSON & kode error API: @@docs/02-engineering/04-API_CONTRACTS.md@@
- Wireframe & state tampilan UI: @@docs/01-product/03-UI_UX_SPEC.md@@

## 2. Invariant Finansial (DILARANG KERAS DILANGGAR)
1. **No Floating-Point Money:** Seluruh nominal Rupiah wajib bilangan bulat (@@BIGINT@@ di PostgreSQL, @@number@@ tervalidasi @@Number.isSafeInteger@@ / @@z.number().int()@@ di TypeScript). Tidak ada desimal.
2. **Balanced Double-Entry Ledger:** Setiap perpindahan uang (@@FUNDED@@, @@COMPLETED@@, @@REFUNDED@@) wajib menulis pasangan @@DEBIT@@ dan @@CREDIT@@ di @@ledger_entries@@ dengan @@SUM(DEBIT) === SUM(CREDIT)@@. Dilarang menyimpan saldo hanya dalam satu kolom @@balance@@ yang di-@@UPDATE@@.
3. **Strict Immutability:** Dilarang menulis query @@UPDATE@@ atau @@DELETE@@ pada @@ledger_entries@@ dan @@transaction_messages@@ (juga diblokir trigger database).
4. **Atomic Row Locking:** Semua transisi finansial wajib melalui PostgreSQL RPC dengan @@SELECT ... FOR UPDATE@@ dan @@idempotency_key@@ unik agar kebal *race condition* & *double payout*.
5. **Server-Side Authority:** Nilai @@admin_fee@@, @@buyer_total@@, @@seller_net@@, dan @@auto_release_at@@ wajib dihitung ulang di server. Jangan pernah memercayai angka kalkulasi dari client.

## 3. Aturan Keamanan & Kode
- Validasi semua payload HTTP menggunakan **Zod**.
- Tolak transaksi jika @@seller_id === buyer_id@@ atau pihak/rekening terkait masuk @@blacklisted_accounts@@.
- Semua endpoint @@/api/admin/*@@ wajib memverifikasi @@role === 'ADMIN'@@ di sisi server (bukan hanya di UI).
- Semua endpoint @@/api/cron/*@@ wajib memverifikasi header @@Authorization: Bearer <CRON_SECRET>@@.
- Gunakan @@pnpm@@ sebagai package manager dan TypeScript @@strict: true@@.
- Dilarang mengekspos @@SUPABASE_SERVICE_ROLE_KEY@@, @@PG_SERVER_KEY@@, atau @@CRON_SECRET@@ ke client (@@NEXT_PUBLIC_*@@).
`),

  // ===========================================================================
  // 00-OVERVIEW
  // ===========================================================================
  "docs/00-overview/01-PRD.md": md(`
# PRD: RekberFlow (Platform Rekber & Midman Otomatis)

| Metadata | Detail |
| :--- | :--- |
| **Versi Dokumen** | @@v2.0 (Industry Standard Multi-Doc Pack)@@ |
| **Status** | @@Approved for MVP Development (Sandbox Phase)@@ |
| **Owner** | Product & Engineering |
| **Target Rilis MVP** | 3 Minggu (Web App Fullstack + Payment Gateway Sandbox) |
| **Dokumen Pendukung** | @@docs/01-product/*@@, @@docs/02-engineering/*@@, @@docs/03-security-qa/*@@, @@docs/04-delivery/*@@ |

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
- **M1 — Autentikasi & Profil Pencairan:** Daftar/login via Supabase Auth dan manajemen @@payout_accounts@@ (rekening bank/e-wallet).
- **M2 — Pembuatan Room Transaksi Berbasis Link:** Input judul, deskripsi, nominal (min. Rp50.000), penanggung biaya (@@BUYER@@, @@SELLER@@, @@SPLIT@@), dan mode pencairan (@@INSTANT_ON_DONE@@ / @@HOLD_GARANSI@@) dengan URL unik @@/tx/RF-XXXXXX@@.
- **M3 — Payment Checkout & Webhook Otomatis:** Integrasi QRIS & Virtual Account (Sandbox Midtrans/Xendit) beserta verifikasi *signature* kriptografis dan *idempotency*.
- **M4 — Strict State Machine & Double-Entry Ledger:** Transisi status ketat dengan *pessimistic row locking* (@@SELECT ... FOR UPDATE@@) serta jurnal Debit/Kredit *append-only*.
- **M5 — Transaction Room & Immutable Chat:** Ruang obrolan *real-time* antar Buyer, Seller, dan log sistem lengkap dengan unggah bukti gambar/PDF (maks. 5 MB) yang tidak dapat diedit/dihapus.
- **M6 — Checklist Serah Terima Wajib & Tombol Done:** Tombol **Done & Cairkan** di sisi Buyer terkunci sampai 3 butir *checklist* keamanan akun dicentang.
- **M7 — Auto-Release Anti-Ghosting & Auto-Expire:** *Cron job* otomatis yang mencairkan dana jika Buyer diam melewati batas waktu (default 24 jam setelah @@DELIVERED@@), dan membatalkan transaksi @@PENDING_PAYMENT@@ lewat 2 jam.
- **M8 — Sistem Dispute & Admin Center (@@/admin@@):** Pembukaan komplain dari @@FUNDED@@/@@DELIVERED@@ yang membekukan *timer*, antrean mediasi Admin, eksekusi @@Force Release@@ / @@Force Refund@@ dengan @@admin_notes@@ >= 20 karakter, serta monitor @@PAYOUT_FAILED@@.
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
- **NG4 — Pelacakan Resi Kurir Fisik & Multi-Level Moderator:** Tidak ada integrasi kurir fisik; peran admin 1 level (@@ADMIN@@).

---

## 3. User Stories & Alur Utama
*(Detail Acceptance Criteria Gherkin & diagram sekuens Mermaid ada di @@docs/01-product/01-USER_STORIES_AND_FLOWS.md@@.)*

- Sebagai **Seller**, saya ingin membuat *link* transaksi rekber dengan pilihan penanggung biaya admin, agar saya bisa langsung mengirimnya ke calon pembeli di Discord/WhatsApp tanpa menunggu admin manual.
- Sebagai **Buyer**, saya ingin membayar lewat QRIS/VA berverifikasi instan dan mengikuti *checklist* keamanan akun sebelum menekan **Done**, agar terhindar dari penipuan dan *hackback*.
- Sebagai **Seller**, saya ingin dana tetap cair otomatis jika Buyer menghilang melewati batas waktu pengecekan, agar dana tidak menggantung selamanya.
- Sebagai **Buyer atau Seller**, saya ingin mengajukan **Komplain / Dispute** di ruang bukti terkunci, agar Admin menilai secara objektif tanpa manipulasi chat.
- Sebagai **Admin**, saya ingin memutus sengketa dari satu dashboard dan memblokir rekening penipu permanen, agar operasional ringan dan aman.

**User flow singkat (Happy Path):**
@@Seller Buat Room (/tx/RF-XXXX)@@ -> @@Buyer Gabung & Bayar QRIS/VA@@ -> @@Webhook PG Ubah ke FUNDED + Jurnal Masuk@@ -> @@Seller Kirim Akun & Klik Tandai Dikirim (DELIVERED + Timer 24 Jam)@@ -> @@Buyer Amankan Akun, Centang Checklist, Klik Done@@ -> @@RPC Lock + Jurnal Keluar + Disbursement ke Seller (COMPLETED)@@.

---

## 4. Persyaratan Fungsional
*(Detail JSON & kode error ada di @@docs/02-engineering/04-API_CONTRACTS.md@@.)*

- [ ] **FR-01 Pembuatan Room & Biaya:** Nominal Rp50.000–Rp100.000.000 (@@BIGINT@@). Biaya admin dihitung ulang di server sesuai tabel tier. Error HTTP @@400@@ (input tidak valid) atau @@403@@ (masuk @@blacklisted_accounts@@).
- [ ] **FR-02 Join Room & Pemisahan Pihak:** Pembeli wajib login sebelum membayar. Menolak HTTP @@400@@ (@@SAME_PARTY@@) jika @@buyer_id === seller_id@@, dan @@409@@ (@@ROOM_OCCUPIED@@) jika room sudah terisi.
- [ ] **FR-03 Verifikasi Webhook PG:** Wajib verifikasi *signature* dengan @@timingSafeEqual@@. Sukses memanggil RPC @@mark_transaction_funded_with_lock@@. Signature salah -> HTTP @@401@@; *retry* duplikat -> HTTP @@200@@ idempotent.
- [ ] **FR-04 Ruang Transaksi Immutable:** Akses baca/tulis chat hanya untuk @@seller_id@@, @@buyer_id@@, dan @@ADMIN@@ saat @@FUNDED@@/@@DELIVERED@@/@@DISPUTED@@. Tidak ada edit/hapus pesan; lampiran maks. 5 MB (@@jpg/png/webp/pdf@@).
- [ ] **FR-05 Penyerahan Akun:** Hanya Seller yang dapat memanggil @@/deliver@@ dari status @@FUNDED@@ -> status jadi @@DELIVERED@@ & @@auto_release_at = NOW() + 24 jam@@.
- [ ] **FR-06 Done, Auto-Release & Pencairan:** Buyer wajib kirim @@checklistConfirmed: true@@ + @@idempotencyKey@@ (UUID v4). Eksekusi via RPC @@complete_transaction_with_lock@@ (@@SELECT ... FOR UPDATE@@). Klik ganda -> HTTP @@409@@. Gagal PG -> @@payout_status = FAILED@@ + *alert* Admin.
- [ ] **FR-07 Dispute & Resolusi Admin:** Valid dari @@FUNDED@@/@@DELIVERED@@ (alasan >= 10 char), membekukan @@auto_release_at@@. Resolusi khusus @@ADMIN@@ dengan @@admin_notes >= 20 char@@ + opsi blokir @@blacklisted_accounts@@.

---

## 5. Persyaratan Non-Fungsional & Teknis
- **Performa:** API reguler < 500 ms (p95); *webhook* ke @@FUNDED@@ < 2 detik; *realtime chat* < 300 ms; *cron auto-release* tiap 10 menit.
- **Keamanan:** Supabase Auth (JWT) + RLS + RBAC server-side; 2FA wajib @@ADMIN@@ sebelum *go-live*; trigger PostgreSQL *immutability*; HTTPS/TLS; *rate limit* Upstash Redis (10 req/mnt pada endpoint transaksi/pencairan).
- **Stack:** Next.js 15 App Router (TypeScript Strict) + Tailwind CSS v4 (Vercel), Supabase (PostgreSQL, Auth, Realtime, Storage), Upstash Redis, Vercel Cron, Midtrans/Xendit Sandbox.
- **Skema data inti:** 8 tabel (@@users@@, @@payout_accounts@@, @@blacklisted_accounts@@, @@transactions@@, @@ledger_accounts@@, @@ledger_entries@@, @@transaction_messages@@, @@disputes@@) + 3 RPC atomik. Lihat @@docs/02-engineering/02-DATABASE_AND_ERD.md@@.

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
`),

  "docs/00-overview/02-GLOSSARY.md": md(`
# Kamus Istilah (Glossary) — RekberFlow

| Istilah | Kategori | Definisi Operasional |
| :--- | :--- | :--- |
| **Rekber / Midman (MC)** | Bisnis | Rekening Bersama / *Middleman*; pihak ketiga netral penahan dana hingga serah terima barang/akun selesai. |
| **Link-Based Escrow** | Produk | Rekber tanpa katalog publik; transaksi dibuka lewat tautan unik (@@/tx/RF-XXXX@@) yang dibagikan di WA/Discord/FB. |
| **Pay-in** | Fintech | Uang masuk dari pembeli melalui metode Payment Gateway (QRIS / Virtual Account). |
| **Disbursement (Pay-out)** | Fintech | Transfer dana otomatis dari Payment Gateway ke rekening penjual (saat selesai) atau pembeli (saat refund). |
| **Double-Entry Ledger** | Akuntansi | Pencatatan buku besar berpasangan (@@DEBIT@@ & @@CREDIT@@) yang total selisihnya wajib selalu @@0@@. |
| **Idempotency Key** | Engineering | Kunci unik yang menjamin permintaan berulang (*retry* jaringan / klik ganda) hanya dieksekusi satu kali. |
| **Pessimistic Row Locking** | Engineering | Penguncian baris PostgreSQL (@@SELECT ... FOR UPDATE@@) agar transaksi paralel mengantre dan mencegah *race condition*. |
| **Immutable Audit Log** | Keamanan | Riwayat pesan, bukti, dan buku besar yang bersifat *append-only* (mustahil diubah/dihapus). |
| **Strict State Machine** | Engineering | Peta transisi status ketat yang melarang status melompat di luar alur resmi. |
| **Buyer Ghosting** | Risiko | Pembeli sudah mengamankan akun tetapi menghilang tanpa menekan **Done** sehingga dana penjual tertahan. |
| **Auto-Release** | Produk | Pencairan otomatis oleh *cron* setelah melewati @@auto_release_at@@ tanpa komplain dari pembeli. |
| **Hackback (HB)** | Game Trading | Penjual menarik kembali akun game yang sudah dijual memakai email awal / bukti pembelian pertama / 2FA lama. |
| **Mode Hold Garansi** | Produk | Opsi penahanan dana selama 6/12/24 jam pasca serah terima untuk transaksi akun bernilai tinggi. |
| **Fee Bearer** | Bisnis | Pihak penanggung biaya layanan: @@BUYER@@, @@SELLER@@, atau @@SPLIT@@ (50:50). |
`),

  // ===========================================================================
  // 01-PRODUCT
  // ===========================================================================
  "docs/01-product/01-USER_STORIES_AND_FLOWS.md": md(`
# User Stories, Acceptance Criteria & Sequence Flows

## 1. Diagram Alur Transaksi Normal (*Happy Path* + *Auto-Release*)

~~~mermaid
sequenceDiagram
    autonumber
    actor Seller
    actor Buyer
    participant App as RekberFlow API (Next.js)
    participant DB as PostgreSQL (Supabase)
    participant PG as Payment Gateway

    Seller->>App: POST /api/tx (judul, nominal, feeBearer, payoutAccountId)
    App->>DB: Cek Blacklist & Validasi Payout Account
    App->>PG: Create Invoice (QRIS / VA)
    PG-->>App: pg_reference_id + payment_url
    App->>DB: INSERT transactions (PENDING_PAYMENT)
    App-->>Seller: Return shareUrl (/tx/RF-XXXXXX)

    Seller-->>Buyer: Kirim link via Discord / WhatsApp
    Buyer->>App: POST /api/tx/RF-XXXXXX (Join Room)
    App->>DB: SET buyer_id (Tolak jika buyer_id == seller_id)
    Buyer->>PG: Bayar via QRIS / Virtual Account
    PG->>App: POST /api/webhooks/pg (Signed SHA-512)
    App->>App: Verify Signature (timingSafeEqual)
    App->>DB: RPC mark_transaction_funded_with_lock (FOR UPDATE)
    DB-->>App: Status = FUNDED + Ledger Masuk

    Seller->>DB: Kirim data akun & bukti di Immutable Chat
    Seller->>App: POST /api/tx/RF-XXXXXX/deliver
    App->>DB: Status = DELIVERED, auto_release_at = NOW() + 24h

    alt Buyer Klik Done
        Buyer->>App: POST /api/tx/RF-XXXXXX/complete (checklist=true, idempotencyKey)
    else Buyer Ghosting > 24 Jam
        App->>App: Cron GET /api/cron/auto-release (tiap 10 mnt)
    end

    App->>DB: RPC complete_transaction_with_lock (FOR UPDATE)
    DB-->>App: Status = COMPLETED + Ledger Keluar Seimbang
    App->>PG: Execute Disbursement ke Rekening Seller
    PG-->>App: Disbursement Succeeded
    App->>DB: UPDATE payout_status = SUCCEEDED
~~~

## 2. Diagram Alur Sengketa (*Dispute & Admin Mediation*)

~~~mermaid
sequenceDiagram
    autonumber
    actor Party as Buyer / Seller
    actor Admin
    participant App as RekberFlow API
    participant DB as PostgreSQL
    participant Alert as Discord/Telegram Alert

    Party->>App: POST /api/tx/RF-XXXXXX/dispute (reason >= 10 char)
    App->>DB: INSERT disputes (OPEN), Status = DISPUTED, auto_release_at = NULL
    App->>DB: INSERT System Log ke Immutable Chat
    App->>Alert: Kirim Notifikasi Sengketa Baru ke Admin

    Admin->>App: Buka /admin & periksa bukti immutable
    Admin->>App: POST /api/admin/disputes/:id/resolve (RELEASE/REFUND + notes >= 20 char)
    alt Menang Seller (RESOLVED_RELEASE)
        App->>DB: RPC complete_transaction_with_lock
    else Menang Buyer (RESOLVED_REFUND)
        App->>DB: RPC refund_transaction_with_lock
    end
    opt Pelaku Terbukti Menipu
        App->>DB: UPSERT blacklisted_accounts (rekening/HP/email)
    end
    App-->>Admin: 200 OK + Dispute Closed
~~~

---

## 3. Acceptance Criteria (Format Gherkin)

### US-101: Pembuatan Room oleh Seller
- **AC-101.1 (Sukses Split Fee):**
  - **Given** Seller login dan punya @@payout_account@@ aktif yang bersih dari *blacklist*,
  - **When** Seller input nominal @@350000@@ dengan @@feeBearer: "SPLIT"@@,
  - **Then** server menghitung @@admin_fee = 10000@@, @@buyer_total = 355000@@, @@seller_net = 345000@@, membuat invoice PG, dan mengembalikan @@shareUrl@@.
- **AC-101.2 (Nominal Terlalu Kecil):**
  - **Given** Seller input nominal @@25000@@,
  - **When** dikirim ke @@POST /api/tx@@,
  - **Then** ditolak HTTP @@400@@ (@@VALIDATION_ERROR@@).
- **AC-101.3 (Rekening Terblokir):**
  - **Given** rekening Seller ada di @@blacklisted_accounts@@,
  - **When** dikirim ke @@POST /api/tx@@,
  - **Then** ditolak HTTP @@403@@ (@@BLACKLISTED@@) tanpa membuat invoice PG.

### US-102: Buyer Gabung Room
- **AC-102.1 (Anti Self-Dealing):** Seller membuka link sendiri dan mencoba gabung sebagai Buyer -> ditolak HTTP @@400@@ (@@SAME_PARTY@@).
- **AC-102.2 (Room Terisi):** Buyer B mencoba gabung ke room yang sudah memiliki Buyer A -> ditolak HTTP @@409@@ (@@ROOM_OCCUPIED@@).

### US-201: Verifikasi Webhook Pembayaran
- **AC-201.1 (Valid):** Signature cocok & @@gross_amount@@ tepat -> status @@FUNDED@@, 2 baris *ledger* tertulis, log sistem muncul di chat.
- **AC-201.2 (Retry Duplikat):** Webhook yang sama datang 3x -> panggilan ke-2 & ke-3 mengembalikan HTTP @@200@@ (@@already_processed: true@@) tanpa jurnal tambahan.
- **AC-201.3 (Signature Palsu):** Signature tidak cocok -> ditolak HTTP @@401@@ (@@INVALID_SIGNATURE@@).

### US-202: Checklist Wajib & Anti Double-Click Done
- **AC-202.1 (Checklist Belum Lengkap):** Tombol Done di UI nonaktif dan API menolak jika @@checklistConfirmed !== true@@ (HTTP @@400@@).
- **AC-202.2 (Race Condition 5x Klik Paralel):** Tepat 1 eksekusi memicu @@COMPLETED@@ & *Disbursement*; 4 sisanya mendapat respons idempotent / HTTP @@409@@ dengan 0 *double payout*.

### US-203: Auto-Release & Dispute Freeze
- **AC-203.1 (Auto-Release):** Status @@DELIVERED@@ dengan @@auto_release_at <= NOW()@@ otomatis dicairkan saat cron berjalan.
- **AC-203.2 (Dispute Freeze):** Begitu komplain dibuka, @@auto_release_at@@ menjadi @@NULL@@ sehingga cron mustahil mencairkan dana selama mediasi berlangsung.
`),

  "docs/01-product/02-BUSINESS_RULES.md": md(`
# Aturan Bisnis (Business Rules) — RekberFlow

## 1. Struktur Biaya Admin & Margin (Skema v1.0: All-In Tiered)

### Estimasi Modal Payment Gateway (Indonesia)
- **Pay-in QRIS:** ~0,7% dari total bayar Buyer.
- **Pay-in Virtual Account:** Flat Rp3.000 – Rp4.500 per transaksi.
- **Pay-out / Disbursement API:** Flat Rp2.500 – Rp4.500 per pencairan.

### Tabel Tarif Biaya Admin RekberFlow
| Rentang Harga Barang (@@item_amount@@) | Biaya Admin (@@admin_fee@@) | Aturan Metode Bayar | Estimasi Modal PG | Estimasi Profit Bersih |
| :--- | :--- | :--- | :--- | :--- |
| Rp50.000 – Rp100.000 | **Rp5.000** (flat) | Wajib QRIS (VA dimatikan) | Rp2.850 – Rp3.200 | Rp1.800 – Rp2.150 |
| Rp100.001 – Rp500.000 | **Rp10.000** (flat) | QRIS / VA | Rp3.200 – Rp6.500 | Rp3.500 – Rp6.800 |
| Rp500.001 – Rp1.000.000 | **Rp15.000** (flat) | VA lebih hemat | Rp6.500 – Rp8.500 | Rp6.500 – Rp8.500 |
| > Rp1.000.000 | **1,5%** (bulat atas per Rp100, **Cap Rp50.000**) | VA / QRIS | Rp6.500 – Rp9.000 | Rp6.000 – Rp41.000 |

> **Aturan Proteksi Margin (BR-01):** Untuk transaksi @@<= Rp100.000@@, opsi Virtual Account (biaya flat Rp4.000) dimatikan di *checkout*—hanya QRIS yang aktif—supaya margin tidak pernah minus.

---

## 2. Rumus Pembagian Biaya (@@fee_bearer@@)
Wajib mematuhi invariant: @@buyer_total === seller_net + admin_fee@@.

| @@fee_bearer@@ | Rumus @@buyer_total@@ | Rumus @@seller_net@@ | Pembulatan Ganjil |
| :--- | :--- | :--- | :--- |
| @@BUYER@@ | @@item_amount + admin_fee@@ | @@item_amount@@ | N/A |
| @@SELLER@@ | @@item_amount@@ | @@item_amount - admin_fee@@ | N/A |
| @@SPLIT@@ | @@item_amount + (admin_fee - floor(admin_fee / 2))@@ | @@item_amount - floor(admin_fee / 2)@@ | Sisa Rp1 ke Buyer |

---

## 3. Batasan Nominal & Waktu (*Limits & Timers*)
- **Minimal Transaksi:** Rp50.000.
- **Maksimal Transaksi:** Rp100.000.000 per room.
- **Auto-Expire (@@PENDING_PAYMENT@@):** 2 jam sejak room dibuat.
- **Auto-Release Default (Anti-Ghosting):** 24 jam sejak Seller klik *Tandai Dikirim* (@@DELIVERED@@).
- **Mode Hold Garansi Anti-HB:** Opsi 6, 12, atau 24 jam.
- **Batas Lampiran Bukti:** 5 MB per file (@@image/jpeg@@, @@image/png@@, @@image/webp@@, @@application/pdf@@).

---

## 4. Kebijakan Sengketa, SLA & Blacklist
1. **Jendela Komplain:** Hanya valid saat @@FUNDED@@ atau @@DELIVERED@@. Setelah @@COMPLETED@@ (Buyer sudah centang *checklist* & klik Done), transaksi final secara dana; laporan *hackback* pasca-selesai tetap diproses untuk pemblokiran permanen pelaku di @@blacklisted_accounts@@.
2. **Standar Bukti Utama:** Hanya pesan & lampiran di dalam *Immutable Room* RekberFlow yang diakui sebagai bukti primer. Chat WA/Discord hanya bukti pendukung.
3. **Target SLA Admin:** Respons pertama < 2 jam (08.00–22.00 WIB); putusan final maksimal 1x24 jam setelah bukti lengkap.
4. **Normalisasi Blacklist:** Pengenal (@@BANK_ACCOUNT@@, @@PHONE@@, @@EMAIL@@) disimpan dalam format @@trim().toLowerCase()@@ tanpa spasi/tanda hubung agar tidak bisa diakali variasi spasi.

---

## 5. Batasan Legalitas (Indonesia)
- **MVP Sandbox:** Wajib menampilkan banner jelas *"MODE SANDBOX / SIMULASI — BUKAN TRANSAKSI UANG ASLI"*.
- **Produksi (Uang Asli):** Dilarang menyimpan saldo mengendap (*e-wallet*); seluruh dana wajib menumpang jalur Payment Gateway berizin Bank Indonesia (*Accept Payment + Disbursement*), dengan badan usaha minimal **PT Perorangan** (AHU) dan pendaftaran **PSE Komdigi**.
`),

  "docs/01-product/03-UI_UX_SPEC.md": md(`
# Spesifikasi UI/UX & States — RekberFlow

## 1. Prinsip Desain
- **Tema:** *Sleek Minimalist Dark* (latar @@#09090b@@, kartu @@#18181b@@, border @@#27272a@@, aksen sukses Emerald @@#10b981@@, peringatan Amber @@#f59e0b@@, bahaya/dispute Red @@#ef4444@@).
- **Kejelasan Angka:** Seluruh nominal Rupiah wajib memakai @@tabular-nums@@ agar digit sejajar rapi.
- **Mobile-First:** Dioptimalkan untuk pembeli yang membuka link @@/tx/RF-XXXX@@ dari browser HP (WhatsApp/Discord).

## 2. Peta Rute Halaman
| Rute | Akses | Fungsi Utama |
| :--- | :--- | :--- |
| @@/@@ | Publik / User | Landing + Kalkulator Biaya Interaktif + Form Cepat Buat Room |
| @@/auth@@ | Publik | Login & Registrasi (Supabase Auth) + redirect kembali ke @@/tx/[code]@@ |
| @@/dashboard@@ | User Login | Riwayat & daftar transaksi aktif (sebagai Seller / Buyer) |
| @@/settings/payout@@ | User Login | Kelola rekening bank / e-wallet pencairan (@@payout_accounts@@) |
| @@/tx/[code]@@ | Pihak Terkait & Admin | **Layar Inti:** Stepper, Ringkasan Escrow, Tombol Aksi, Checklist, & Immutable Chat |
| @@/admin@@ | @@ADMIN@@ Only | Antrean Sengketa, Monitor @@PAYOUT_FAILED@@, Rekonsiliasi Ledger, & Blacklist |

## 3. Wireframe Layar Inti: @@/tx/[code]@@

~~~text
+-----------------------------------------------------------------------+
| [RF] RekberFlow          Room: RF-8X92KP          [Badge: DELIVERED]  |
+-----------------------------------------------------------------------+
| STEPPER: (v) Dibuat -> (v) Dibayar -> (v) Dikirim -> ( ) Selesai      |
+-----------------------------------+-----------------------------------+
| KARTU RINGKASAN ESCROW            | RUANG CHAT & BUKTI [Locked Icon]  |
| Judul: Akun Roblox Blox Fruits    | --------------------------------- |
| Harga Barang     : Rp250.000      | [SYS] Pembayaran Rp260.000        |
| Biaya Layanan    : Rp10.000       |       terverifikasi otomatis.     |
| --------------------------------- |                                   |
| Total Bayar Buyer: Rp260.000      | [Seller] Ini data login & bukti   |
| Net Terima Seller: Rp250.000      | [Lampiran: screenshot_unbind.png] |
|                                   |                                   |
| [Countdown: Auto-Release 23:41:10]| [SYS] Seller menandai terkirim.   |
|                                   |       Timer 24 jam aktif.         |
| +-------------------------------+ |                                   |
| | CHECKLIST SERAH TERIMA (BUYER)| | --------------------------------- |
| | [x] Sudah login & cek spek    | | [ Input pesan... ] [Clip] [Kirim] |
| | [x] Sudah ganti email & pass  | | *Pesan tidak dapat diedit/dihapus |
| | [x] 2FA lama mati & logout all| |                                   |
| | [  DONE & CAIRKAN DANA  ]     | |                                   |
| +-------------------------------+ |                                   |
| [ ! Ajukan Komplain / Dispute ]   |                                   |
+-----------------------------------+-----------------------------------+
~~~

## 4. Matriks Aksi UI per Status & Peran
| Status | Aksi **Seller** | Aksi **Buyer** | Chat |
| :--- | :--- | :--- | :--- |
| @@PENDING_PAYMENT@@ | Salin Link + Countdown 2 jam | Gabung Room -> Bayar QRIS/VA | Terkunci |
| @@FUNDED@@ | Tombol **Tandai Akun Dikirim** + Komplain | Menunggu pengiriman + Komplain | **Aktif** |
| @@DELIVERED@@ | Pantau Countdown Auto-Release + Komplain | **Checklist 3 butir + Tombol Done** + Komplain | **Aktif** |
| @@DISPUTED@@ | Banner merah *"Mediasi Admin — Timer Beku"* | Banner merah *"Mediasi Admin — Timer Beku"* | **Aktif (+Admin)** |
| @@COMPLETED@@ | Status pencairan (@@payout_status@@) | Struk transaksi selesai | Read-only |
| @@REFUNDED@@ | Banner dana dikembalikan ke Buyer | Status refund ke rekening Buyer | Read-only |
| @@CANCELLED@@ | Banner kedaluwarsa | Banner link tidak berlaku | Nonaktif |

## 5. Edge Cases di UI
- **Anti Double-Submit:** Setiap tombol aksi finansial langsung berubah ke @@disabled@@ + spinner saat diklik, dan membangkitkan @@idempotencyKey@@ (UUID v4) baru per klik.
- **Status @@PAYOUT_FAILED@@:** Tampilkan pesan tenang ke user (*"Transaksi selesai! Pencairan sedang dalam penanganan prioritas tim kami — dana Anda 100% aman"*) tanpa menampilkan error mentah bank.
`),

  // ===========================================================================
  // 02-ENGINEERING
  // ===========================================================================
  "docs/02-engineering/01-SYSTEM_ARCHITECTURE.md": md(`
# Arsitektur Sistem — RekberFlow

## 1. Topologi Cloud

~~~mermaid
flowchart TB
    Client["Browser / Mobile Web (Buyer, Seller, Admin)"]
    Vercel["Next.js 15 App Router (Vercel Serverless API)"]
    Cron["Vercel Cron (*/10 * * * *)"]
    Redis["Upstash Redis (Rate Limit)"]
    PG["Payment Gateway (Midtrans / Xendit Sandbox)"]
    Alert["Admin Alert Webhook (Discord / Telegram)"]

    subgraph Supabase["Supabase Platform"]
        Auth["Supabase Auth (JWT + 2FA)"]
        DB[("PostgreSQL 15+ (ACID, RLS, Triggers, RPC Locks)")]
        RT["Supabase Realtime (WebSocket Chat)"]
        Store["Supabase Storage (Private Bucket)"]
    end

    Client <-->|HTTPS| Vercel
    Client <-->|WSS| RT
    Vercel <--> Auth
    Vercel <-->|SQL + Atomic RPC| DB
    Vercel <--> Store
    Vercel <--> Redis
    Vercel <-->|Invoice / Disbursement| PG
    PG -->|Signed Webhook POST /api/webhooks/pg| Vercel
    Cron -->|Bearer CRON_SECRET| Vercel
    Vercel -->|Dispute / Payout Failed| Alert
~~~

## 2. Strict State Machine

~~~mermaid
stateDiagram-v2
    [*] --> PENDING_PAYMENT: Seller buat room
    PENDING_PAYMENT --> FUNDED: Webhook PG Valid (RPC Lock)
    PENDING_PAYMENT --> CANCELLED: Cron Expire (> 2 jam)
    FUNDED --> DELIVERED: Seller klik Tandai Dikirim
    FUNDED --> DISPUTED: Buyer/Seller buka Komplain
    DELIVERED --> COMPLETED: Buyer klik Done / Cron Auto-Release (RPC Lock)
    DELIVERED --> DISPUTED: Buyer/Seller buka Komplain (Timer Beku)
    DISPUTED --> COMPLETED: Admin Force Release (RPC Lock)
    DISPUTED --> REFUNDED: Admin Force Refund (RPC Lock)
    COMPLETED --> [*]
    REFUNDED --> [*]
    CANCELLED --> [*]
~~~

## 3. Strategi Konkurensi & Pemisahan Status
1. **Pessimistic Row Locking:** Jika Buyer menekan **Done** tepat bersamaan dengan *cron* @@auto-release@@, @@SELECT ... FOR UPDATE@@ di PostgreSQL RPC memaksa proses kedua menunggu hingga proses pertama @@COMMIT@@. Saat proses kedua membaca baris tersebut, status sudah @@COMPLETED@@ sehingga langsung berhenti (0 *double payout*).
2. **Pemisahan @@status@@ vs @@payout_status@@:** Status bisnis transaksi (@@COMPLETED@@/@@REFUNDED@@) terpisah dari status transfer bank (@@NOT_STARTED@@ -> @@PROCESSING@@ -> @@SUCCEEDED@@ / @@FAILED@@). Jika bank gangguan, status bisnis tetap terkunci agar tidak terjadi pencairan ganda, sedangkan Admin bisa menjalankan **Retry Disbursement** pada transaksi berstatus @@FAILED@@.
3. **Jalur Migrasi ke Produksi:** MVP berjalan di Vercel + Supabase Free Tier (Rp0); saat *go-live* uang asli, pindahkan ke VPS Jakarta/Singapura (2–4 vCPU, 4 GB RAM, Docker + Easypanel), aktifkan Cloudflare WAF, backup database harian, dan monitoring Sentry/Uptime.
`),

  "docs/02-engineering/02-DATABASE_AND_ERD.md": md(`
# Desain Database, ERD & Kontrak RPC — RekberFlow

## 1. Entity Relationship Diagram (ERD)

~~~mermaid
erDiagram
    users ||--o{ payout_accounts : "memiliki"
    users ||--o{ transactions : "seller"
    users ||--o{ transactions : "buyer"
    payout_accounts ||--o{ transactions : "tujuan cair"
    transactions ||--o{ ledger_entries : "menghasilkan jurnal"
    ledger_accounts ||--o{ ledger_entries : "pos akun"
    transactions ||--o{ transaction_messages : "chat/bukti"
    users ||--o{ transaction_messages : "pengirim"
    transactions ||--o| disputes : "sengketa"
    users ||--o{ blacklisted_accounts : "diblokir admin"

    users {
        uuid id PK
        text email UK
        text full_name
        text phone UK
        text role "USER | ADMIN"
        boolean is_banned
    }
    payout_accounts {
        uuid id PK
        uuid user_id FK
        text bank_code
        text account_number
        text account_holder
    }
    transactions {
        uuid id PK
        text tx_code UK
        uuid seller_id FK
        uuid buyer_id FK
        bigint item_amount
        bigint admin_fee
        bigint buyer_total
        bigint seller_net
        text fee_bearer
        text status
        text payout_status
        text pg_reference_id UK
        text payout_reference_id UK
        timestamptz auto_release_at
    }
    ledger_accounts {
        uuid id PK
        text code UK "PG_CLEARING | ESCROW_POOL | PLATFORM_FEE"
    }
    ledger_entries {
        uuid id PK
        uuid transaction_id FK
        uuid ledger_account_id FK
        text direction "DEBIT | CREDIT"
        bigint amount
        text idempotency_key UK
    }
    transaction_messages {
        uuid id PK
        uuid transaction_id FK
        uuid sender_id FK
        text message
        text attachment_url
        boolean is_system_log
    }
    disputes {
        uuid id PK
        uuid transaction_id UK
        uuid opened_by FK
        text reason
        text status
        text admin_notes
        uuid resolved_by FK
    }
    blacklisted_accounts {
        uuid id PK
        text identifier_type "BANK_ACCOUNT | PHONE | EMAIL"
        text identifier_value UK
        text reason
    }
~~~

## 2. Constraint & Trigger Kritis
- @@CONSTRAINT chk_distinct_parties CHECK (buyer_id IS NULL OR seller_id <> buyer_id)@@ pada @@transactions@@.
- Semua nominal memakai @@BIGINT@@ dengan @@CHECK (item_amount >= 50000)@@.
- Trigger @@BEFORE UPDATE OR DELETE@@ (@@prevent_mutation()@@) dipasang di @@ledger_entries@@ dan @@transaction_messages@@ agar mutasi historis mustahil dilakukan.

## 3. Partial Indexes untuk Performa
- @@idx_tx_code@@ pada @@transactions(tx_code)@@ — lookup halaman room.
- @@idx_tx_auto_release@@ pada @@transactions(status, auto_release_at) WHERE status = 'DELIVERED'@@ — scan *cron* super cepat.
- @@idx_tx_expire@@ pada @@transactions(status, expires_at) WHERE status = 'PENDING_PAYMENT'@@ — bersih-bersih room kedaluwarsa.
- @@idx_disputes_open@@ pada @@disputes(status) WHERE status = 'OPEN'@@ — antrean Admin.

## 4. Kontrak 3 Fungsi RPC Atomik (@@SECURITY DEFINER@@)
1. @@mark_transaction_funded_with_lock(p_pg_ref TEXT, p_paid_amount BIGINT)@@ — Lock baris, cek idempotency, cocokkan nominal, ubah ke @@FUNDED@@, tulis 2 baris *ledger*, tambah system log.
2. @@complete_transaction_with_lock(p_tx_id UUID, p_payout_ref TEXT, p_actor_note TEXT)@@ — Lock baris, validasi @@DELIVERED/DISPUTED@@, ubah ke @@COMPLETED@@ + @@payout_status = PROCESSING@@, tulis jurnal keluar seimbang.
3. @@refund_transaction_with_lock(p_tx_id UUID, p_refund_ref TEXT, p_actor_note TEXT)@@ — Lock baris, validasi @@DISPUTED@@, ubah ke @@REFUNDED@@, tulis jurnal pengembalian penuh ke Buyer.

## 5. Kebijakan Row Level Security (RLS)
- @@users@@ & @@payout_accounts@@: hanya pemilik (@@auth.uid()@@).
- @@transactions@@ & @@transaction_messages@@: hanya @@seller_id@@, @@buyer_id@@, atau @@ADMIN@@ (mutasi status hanya via Server API / RPC).
- @@ledger_entries@@ & @@blacklisted_accounts@@: tertutup dari publik, hanya diakses via @@service_role@@ di server.
`),

  "docs/02-engineering/03-LEDGER_ACCOUNTING.md": md(`
# Spesifikasi Akuntansi Double-Entry Ledger — RekberFlow

## 1. Bagan Akun (*Chart of Accounts*)
| Kode Akun | Tipe | Makna |
| :--- | :--- | :--- |
| @@PG_CLEARING@@ | Aset (Kas di PG) | Uang masuk dari pembeli (@@DEBIT@@) dan keluar saat *disbursement* (@@CREDIT@@). |
| @@ESCROW_POOL@@ | Kewajiban | Dana titipan aktif milik pengguna yang sedang ditahan selama transaksi berjalan. |
| @@PLATFORM_FEE@@ | Pendapatan | Pendapatan kotor biaya layanan yang baru diakui saat transaksi @@COMPLETED@@. |

## 2. Contoh Jurnal (T-Accounts)

### Skenario A: Biaya Ditanggung Buyer (Barang Rp250.000, Fee Rp10.000 -> Total Rp260.000)
1. **Event @@FUNDED@@:**
   - @@DEBIT  PG_CLEARING   Rp260.000@@ (key: @@funded:RF-XXXX:pg_in@@)
   - @@CREDIT ESCROW_POOL   Rp260.000@@ (key: @@funded:RF-XXXX:escrow_in@@)
2. **Event @@COMPLETED@@:**
   - @@DEBIT  ESCROW_POOL   Rp260.000@@ (key: @@PAYOUT-RF-XXXX:escrow_out@@)
   - @@CREDIT PG_CLEARING   Rp250.000@@ (key: @@PAYOUT-RF-XXXX:seller_out@@)
   - @@CREDIT PLATFORM_FEE  Rp10.000@@  (key: @@PAYOUT-RF-XXXX:platform_fee@@)
   *Hasil: @@ESCROW_POOL = 0@@; sisa kas di @@PG_CLEARING (Rp10.000) === PLATFORM_FEE (Rp10.000)@@.*

### Skenario B: Dispute Refund Penuh ke Buyer (@@REFUNDED@@)
1. **Event @@FUNDED@@:** @@DEBIT PG_CLEARING Rp260.000@@ / @@CREDIT ESCROW_POOL Rp260.000@@.
2. **Event @@REFUNDED@@:** @@DEBIT ESCROW_POOL Rp260.000@@ / @@CREDIT PG_CLEARING Rp260.000@@.
   *Hasil: @@ESCROW_POOL = 0@@, @@PG_CLEARING = 0@@, @@PLATFORM_FEE = 0@@.*

## 3. Query SQL Rekonsiliasi Harian (Audit Kesehatan)

### Query 1 — Cek Selisih Debit vs Kredit per Transaksi (Wajib 0 Baris)
~~~sql
SELECT
  transaction_id,
  SUM(CASE WHEN direction = 'DEBIT'  THEN amount ELSE 0 END) AS total_debit,
  SUM(CASE WHEN direction = 'CREDIT' THEN amount ELSE 0 END) AS total_credit,
  SUM(CASE WHEN direction = 'DEBIT'  THEN amount ELSE -amount END) AS discrepancy
FROM public.ledger_entries
GROUP BY transaction_id
HAVING SUM(CASE WHEN direction = 'DEBIT' THEN amount ELSE -amount END) <> 0;
~~~

### Query 2 — Cek Total Escrow Ledger vs Transaksi Aktif (Wajib @@variance = 0@@)
~~~sql
WITH escrow_ledger AS (
  SELECT COALESCE(SUM(CASE WHEN le.direction = 'CREDIT' THEN le.amount ELSE -le.amount END), 0) AS ledger_escrow
  FROM public.ledger_entries le
  JOIN public.ledger_accounts la ON la.id = le.ledger_account_id
  WHERE la.code = 'ESCROW_POOL'
),
active_tx AS (
  SELECT COALESCE(SUM(buyer_total), 0) AS expected_escrow
  FROM public.transactions
  WHERE status IN ('FUNDED', 'DELIVERED', 'DISPUTED')
)
SELECT ledger_escrow, expected_escrow, (ledger_escrow - expected_escrow) AS variance
FROM escrow_ledger, active_tx;
~~~
`),

  "docs/02-engineering/04-API_CONTRACTS.md": md(`
# Kontrak REST API — RekberFlow

Format respons standar di semua endpoint @@/api/*@@:
~~~json
// Sukses
{ "ok": true, "data": {} }

// Error
{ "ok": false, "error": { "code": "ERROR_CODE", "message": "Pesan ramah pengguna", "details": {} } }
~~~

## 1. Daftar Endpoint
| Method | Endpoint | Auth | Rate Limit | Fungsi |
| :--- | :--- | :--- | :--- | :--- |
| @@GET@@ | @@/api/tx@@ | User JWT | 60/mnt | Daftar transaksi milik user login |
| @@POST@@ | @@/api/tx@@ | User JWT | 10/mnt | Buat room baru + invoice PG |
| @@GET@@ | @@/api/tx/[code]@@ | Session/Party | 60/mnt | Detail room & pesan *immutable* |
| @@POST@@ | @@/api/tx/[code]@@ | User JWT | 10/mnt | Buyer gabung ke room |
| @@POST@@ | @@/api/webhooks/pg@@ | PG Signature | Signed | Verifikasi bayar dari Midtrans/Xendit |
| @@POST@@ | @@/api/tx/[code]/deliver@@ | Seller JWT | 10/mnt | Seller tandai akun diserahkan |
| @@POST@@ | @@/api/tx/[code]/complete@@ | Buyer JWT | 10/mnt | Buyer konfirmasi checklist & klik Done |
| @@POST@@ | @@/api/tx/[code]/dispute@@ | Party JWT | 5/mnt | Buka komplain & bekukan timer |
| @@POST@@ | @@/api/admin/disputes/[id]/resolve@@ | Admin JWT | 30/mnt | Putusan Admin + opsi Blacklist |
| @@POST@@ | @@/api/admin/payouts/[code]/retry@@ | Admin JWT | 10/mnt | Retry Disbursement yang gagal |
| @@GET@@ | @@/api/cron/auto-release@@ | @@CRON_SECRET@@ | Internal | Auto-expire & auto-release |

## 2. Contoh Payload Inti

### @@POST /api/tx@@ (Request -> Response 201)
~~~json
// Request
{
  "title": "Akun Roblox Blox Fruits Max Level",
  "itemAmount": 250000,
  "feeBearer": "BUYER",
  "payoutMode": "INSTANT_ON_DONE",
  "holdHours": 0,
  "sellerPayoutAccountId": "550e8400-e29b-41d4-a716-446655440000"
}

// Response 201
{
  "ok": true,
  "data": {
    "tx_code": "RF-8X92KP",
    "shareUrl": "https://rekberflow.id/tx/RF-8X92KP",
    "item_amount": 250000,
    "admin_fee": 10000,
    "buyer_total": 260000,
    "seller_net": 250000,
    "status": "PENDING_PAYMENT",
    "pg_payment_url": "https://app.sandbox.midtrans.com/snap/v2/vtweb/..."
  }
}
~~~

### @@POST /api/tx/[code]/complete@@ (Request)
~~~json
{
  "checklistConfirmed": true,
  "idempotencyKey": "c7c9e667-7425-40de-944b-e07fc1f90ae7"
}
~~~

### @@POST /api/admin/disputes/[id]/resolve@@ (Request)
~~~json
{
  "decision": "RESOLVED_REFUND",
  "adminNotes": "Bukti video login buyer menunjukkan sandi salah dan seller tidak merespons 12 jam.",
  "blacklistTarget": {
    "identifierType": "BANK_ACCOUNT",
    "identifierValue": "1234567890",
    "reason": "Penipuan akun game pada transaksi RF-8X92KP"
  }
}
~~~

## 3. Katalog Kode Error
| HTTP | Code | Makna |
| :--- | :--- | :--- |
| @@400@@ | @@VALIDATION_ERROR@@ | Input gagal validasi Zod |
| @@400@@ | @@SAME_PARTY@@ | Seller mencoba jadi Buyer di room sendiri |
| @@401@@ | @@UNAUTHORIZED@@ / @@INVALID_SIGNATURE@@ | Belum login atau signature webhook salah |
| @@403@@ | @@FORBIDDEN@@ / @@BLACKLISTED@@ | Bukan pihak sah/Admin, atau akun/rekening diblokir |
| @@404@@ | @@NOT_FOUND@@ | Kode transaksi atau ID dispute tidak ditemukan |
| @@409@@ | @@INVALID_STATE@@ / @@ROOM_OCCUPIED@@ / @@COMPLETE_CONFLICT@@ | Pelanggaran state machine atau request paralel |
| @@429@@ | @@RATE_LIMITED@@ | Melebihi batas permintaan per menit |
`),

  // ===========================================================================
  // 03-SECURITY-QA
  // ===========================================================================
  "docs/03-security-qa/01-SECURITY_AND_THREAT_MODEL.md": md(`
# Model Keamanan & Threat Modeling (STRIDE) — RekberFlow

| Kategori | Skenario Ancaman | Dampak | Kontrol & Mitigasi |
| :--- | :--- | :--- | :--- |
| **Spoofing** | Kirim *fake webhook* @@settlement@@ palsu ke @@/api/webhooks/pg@@ tanpa transfer uang. | Kritis | Verifikasi wajib @@SHA-512(order_id + status_code + gross_amount + ServerKey)@@ via @@crypto.timingSafeEqual@@ + pencocokan nominal tepat. |
| **Tampering** | Penipu menghapus/mengedit pesan data akun di *room chat* sebelum sengketa diperiksa. | Tinggi | Tidak ada API edit/hapus pesan **dan** trigger @@trg_messages_immutable@@ memblokir mutasi di PostgreSQL. |
| **Tampering** | User memodifikasi payload agar @@admin_fee = 0@@ atau nominal kecil. | Kritis | Server menghitung ulang seluruh angka dari @@itemAmount@@ memakai @@calculateEscrowBreakdown()@@. |
| **Repudiation** | Pihak transaksi menyangkal waktu kirim atau keputusan mediasi. | Tinggi | *Immutable system log* bertimestamp server + @@admin_notes >= 20 char@@, @@resolved_by@@, @@resolved_at@@. |
| **Info Disclosure** | Orang luar menebak URL @@/tx/RF-XXXX@@ untuk mengintip password akun di chat. | Kritis | RLS membatasi baca @@transaction_messages@@ hanya untuk @@seller_id@@, @@buyer_id@@, dan @@ADMIN@@; bucket bukti bersifat *private*. |
| **DoS / Abuse** | Spam @@POST /api/tx@@ untuk menghabiskan kuota PG. | Sedang | Upstash Redis *Sliding Window Rate Limiter* (10 req/mnt) + *auto-expire* 2 jam. |
| **Privilege Escalation** | User biasa menembak @@/api/admin/disputes/:id/resolve@@. | Kritis | Pengecekan @@role === 'ADMIN'@@ di middleware **dan** di dalam setiap API Route server. |
| **Race Condition** | Klik ganda tombol **Done** (atau tabrakan dengan *cron*) memicu *double payout*. | Kritis | RPC @@SELECT ... FOR UPDATE@@ + @@UNIQUE@@ pada @@payout_reference_id@@ & @@ledger_entries.idempotency_key@@. |

## Security Headers & Secrets
- @@X-Frame-Options: DENY@@, @@X-Content-Type-Options: nosniff@@, @@Referrer-Policy: strict-origin-when-cross-origin@@.
- Kunci rahasia (@@SUPABASE_SERVICE_ROLE_KEY@@, @@PG_SERVER_KEY@@, @@CRON_SECRET@@) hanya hidup di *server environment*, tidak pernah berawalan @@NEXT_PUBLIC_@@.
- Akun @@ADMIN@@ wajib mengaktifkan 2FA sebelum *go-live* uang asli.
`),

  "docs/03-security-qa/02-QA_TEST_PLAN.md": md(`
# Rencana Pengujian & Matriks QA (Test Plan) — RekberFlow

Syarat rilis (*Go / No-Go*): **100% kasus uji P0 (Finansial & Keamanan) wajib LULUS.**

| ID | Prio | Kategori | Skenario Uji | Ekspektasi Hasil |
| :--- | :---: | :--- | :--- | :--- |
| **TC-01** | P0 | Kalkulasi | Hitung biaya untuk @@50000@@, @@250000@@, @@1000000@@, @@10000000@@ di mode @@BUYER/SELLER/SPLIT@@ | @@buyer_total === seller_net + admin_fee@@; @@10000000@@ kena cap @@50000@@ |
| **TC-02** | P0 | Validasi | Buat room nominal @@49999@@ atau desimal @@100000.5@@ | Ditolak HTTP @@400@@ (@@VALIDATION_ERROR@@) |
| **TC-03** | P0 | Webhook | Kirim webhook @@settlement@@ dengan @@signature_key@@ palsu | Ditolak HTTP @@401@@; status tetap @@PENDING_PAYMENT@@; 0 baris *ledger* |
| **TC-04** | P0 | Idempotency | Kirim webhook @@settlement@@ valid yang sama **3x beruntun** | Ke-1 -> @@FUNDED@@ + 2 baris *ledger*; ke-2 & 3 -> HTTP @@200@@ tanpa baris baru |
| **TC-05** | P0 | Concurrency | Kirim **10 request @@POST /complete@@ paralel** pada 1 transaksi @@DELIVERED@@ | Tepat 1 memicu @@COMPLETED@@ & Disbursement; 9 sisanya @@409@@/idempotent; 0 *double payout* |
| **TC-06** | P0 | Immutability | Jalankan @@UPDATE@@ / @@DELETE@@ SQL pada @@ledger_entries@@ & @@transaction_messages@@ | PostgreSQL menolak dengan error @@append-only@@ |
| **TC-07** | P0 | RBAC | User biasa menembak @@POST /api/admin/disputes/:id/resolve@@ | Ditolak HTTP @@403@@ (@@FORBIDDEN@@) |
| **TC-08** | P0 | Privacy/RLS | User C (pihak luar) mengakses chat transaksi @@RF-XXXX@@ | Pesan kosong / terblokir RLS |
| **TC-09** | P0 | Blacklist | Rekening di @@blacklisted_accounts@@ mencoba membuat room | Ditolak HTTP @@403@@ (@@BLACKLISTED@@) |
| **TC-10** | P1 | Auto-Release | Set @@auto_release_at@@ lewat 1 menit pada @@DELIVERED@@ lalu panggil cron | Status berubah ke @@COMPLETED@@ + jurnal keluar seimbang |
| **TC-11** | P1 | Dispute Freeze | Buka komplain saat @@DELIVERED@@ lalu panggil cron @@auto-release@@ | Transaksi **tidak cair** karena @@DISPUTED@@ & @@auto_release_at IS NULL@@ |
| **TC-12** | P1 | Payout Fail | Gunakan rekening diawali @@0000@@ (fail simulator) lalu Buyer klik Done | Status @@COMPLETED@@, @@payout_status = FAILED@@, *alert* masuk ke Admin |
| **TC-13** | P0 | Rekonsiliasi | Jalankan Query 1 & Query 2 dari @@03-LEDGER_ACCOUNTING.md@@ pasca semua tes | @@discrepancy = 0@@ dan @@variance = 0@@ |
`),

  // ===========================================================================
  // 04-DELIVERY
  // ===========================================================================
  "docs/04-delivery/01-ROADMAP_AND_MILESTONES.md": md(`
# Roadmap Eksekusi & Definition of Done — RekberFlow

## Fase 1: MVP Sandbox (3 Minggu — Biaya Infrastruktur Rp0)

### Minggu 1 — Pondasi Data, Auth & Pay-in
- [ ] Setup Next.js 15 + TypeScript Strict + Tailwind v4 + @@pnpm@@.
- [ ] Eksekusi migrasi SQL (8 tabel, trigger, RLS, 3 RPC atomik) di Supabase.
- [ ] Implementasi @@/auth@@ dan @@/settings/payout@@ (CRUD rekening pencairan).
- [ ] Implementasi @@fee-calculator.ts@@ + unit test Vitest (@@TC-01@@, @@TC-02@@).
- [ ] Bangun @@POST /api/tx@@ & @@POST /api/webhooks/pg@@ (Midtrans/Xendit Sandbox).
- **DoD Minggu 1:** Bayar di Sandbox Simulator mengubah status ke @@FUNDED@@ < 5 detik dan lulus @@TC-03@@ & @@TC-04@@.

### Minggu 2 — Transaction Room, Realtime Chat & Pencairan Atomik
- [ ] Bangun UI @@/tx/[code]@@ (Stepper, rincian biaya, countdown, tombol dinamis per peran).
- [ ] Integrasi Supabase Realtime (chat instan) & Supabase Storage (bukti *private*).
- [ ] Bangun @@POST /api/tx/[code]/deliver@@, Checklist Wajib Buyer, dan @@POST /api/tx/[code]/complete@@ (RPC lock).
- **DoD Minggu 2:** Lulus uji konkurensi 10 klik paralel (@@TC-05@@) dengan 0 *double payout*.

### Minggu 3 — Anti-Ghosting, Dispute Center & Hardening
- [ ] Bangun @@POST /api/tx/[code]/dispute@@ + *alert* Discord/Telegram Admin.
- [ ] Bangun Dashboard @@/admin@@ (antrean sengketa, Force Release/Refund, Retry Payout, Blacklist, widget rekonsiliasi).
- [ ] Pasang Cron @@/api/cron/auto-release@@ (tiap 10 menit) & Upstash Redis *rate limiting*.
- [ ] Jalankan seluruh 13 tes QA dan deploy ke Vercel.
- **DoD Minggu 3:** 100% tes P0 & P1 lulus; siap demo portofolio dan *closed beta* komunitas.

## Fase 2: Kesiapan Produksi & Go-Live Uang Asli (Minggu 4–6)
- [ ] Pendaftaran **PT Perorangan** (AHU) & **PSE Komdigi**.
- [ ] Aktivasi Production API Payment Gateway (*Accept Payment + Disbursement + Account Inquiry*).
- [ ] Migrasi ke VPS produksi (Jakarta/Singapura) + Cloudflare WAF + backup harian + 2FA wajib Admin.
- [ ] Soft launch dengan cap nominal awal Rp1.000.000 per room selama 2 minggu pertama.

## Fase 3: Ekspansi & Monetisasi Lanjutan (Bulan 2–3)
- [ ] Rilis aplikasi Android di Play Store (Flutter / TWA) dengan *push notification* asli.
- [ ] Paket langganan **Verified Seller** (badge verifikasi, profil toko, diskon biaya admin 30%).
- [ ] Ekspansi *template checklist* ke segmen jasa *freelance* (coding, desain, joki, video).
`),

  "docs/04-delivery/02-OPS_AND_DISPUTE_RUNBOOK.md": md(`
# Operational & Dispute Mediation Runbook (SOP Admin)

## 1. SOP Mediasi Sengketa Akun Game (@@status = DISPUTED@@)
1. **Triage (< 2 Jam):** Buka *alert* Discord -> masuk @@/admin@@ -> klik *Buka Room & Bukti*. Kirim pesan di chat: *"Admin RekberFlow hadir. Timer dibekukan. Seluruh komunikasi wajib di dalam room ini."*
2. **Pengumpulan Bukti (Batas 12 Jam):**
   - Klaim Buyer (sandi salah / spek tidak sesuai): wajib unggah *screen recording* tanpa potongan dari halaman login sampai pesan error muncul.
   - Klaim Seller (akun sudah diamankan Buyer): wajib unggah bukti email notifikasi perubahan sandi/email dari penerbit game (*Roblox, Moonton, Riot, HoYoverse*).
3. **Keputusan & Eksekusi:**
   | Kondisi Bukti | Putusan | Aksi Tambahan |
   | :--- | :--- | :--- |
   | Seller gagal beri data valid 12 jam / akun palsu | @@RESOLVED_REFUND@@ (ke Buyer) | Masukkan rekening, HP, email Seller ke @@blacklisted_accounts@@ |
   | Buyer terbukti sudah login & ganti email lalu mengada-ada | @@RESOLVED_RELEASE@@ (ke Seller) | Masukkan email & HP Buyer ke @@blacklisted_accounts@@ |
   | Sepakat batal baik-baik sebelum serah terima | @@RESOLVED_REFUND@@ (ke Buyer) | Tanpa blacklist; catat kesepakatan di @@admin_notes@@ |

## 2. SOP Penanganan Pencairan Gagal (@@payout_status = FAILED@@)
- **Gangguan Bank / PG Sementara:** Tunggu 15–30 menit, cek mutasi di dashboard PG (pastikan belum terkirim agar tidak dobel), lalu klik **Retry Disbursement** di @@/admin@@.
- **Nomor Rekening Salah / Tutup:** Minta penerima memperbarui rekening di @@/settings/payout@@, verifikasi nama pemilik rekening, lalu jalankan **Retry Disbursement**.

## 3. SOP Incident Response (Anomali Ledger @@variance <> 0@@)
1. Aktifkan *maintenance flag* pada endpoint pencairan otomatis untuk mencegah eskalasi.
2. Cocokkan @@pg_reference_id@@ 24 jam terakhir antara tabel @@transactions@@ dan mutasi asli di dashboard PG.
3. Jangan pernah mengedit @@ledger_entries@@; seluruh koreksi akuntansi resmi dilakukan melalui jurnal penyesuaian baru (*adjusting entry*).
`),
};

let count = 0;
for (const [relPath, content] of Object.entries(files)) {
  const fullPath = path.resolve(process.cwd(), relPath);
  fs.mkdirSync(path.dirname(fullPath), { recursive: true });
  fs.writeFileSync(fullPath, content, "utf8");
  count++;
  console.log(`✓ Created ${relPath}`);
}

console.log(`\nSelesai! ${count} file dokumentasi RekberFlow berhasil dibuat.`);