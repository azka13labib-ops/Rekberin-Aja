# Roadmap Eksekusi & Definition of Done — RekberFlow

## Fase 1: MVP Sandbox (3 Minggu — Biaya Infrastruktur Rp0)

### Minggu 1 — Pondasi Data, Auth & Pay-in
- [ ] Setup Next.js 15 + TypeScript Strict + Tailwind v4 + `pnpm`.
- [ ] Eksekusi migrasi SQL (8 tabel, trigger, RLS, 3 RPC atomik) di Supabase.
- [ ] Implementasi `/auth` dan `/settings/payout` (CRUD rekening pencairan).
- [ ] Implementasi `fee-calculator.ts` + unit test Vitest (`TC-01`, `TC-02`).
- [ ] Bangun `POST /api/tx` & `POST /api/webhooks/pg` (Midtrans/Xendit Sandbox).
- **DoD Minggu 1:** Bayar di Sandbox Simulator mengubah status ke `FUNDED` < 5 detik dan lulus `TC-03` & `TC-04`.

### Minggu 2 — Transaction Room, Realtime Chat & Pencairan Atomik
- [ ] Bangun UI `/tx/[code]` (Stepper, rincian biaya, countdown, tombol dinamis per peran).
- [ ] Integrasi Supabase Realtime (chat instan) & Supabase Storage (bukti *private*).
- [ ] Bangun `POST /api/tx/[code]/deliver`, Checklist Wajib Buyer, dan `POST /api/tx/[code]/complete` (RPC lock).
- **DoD Minggu 2:** Lulus uji konkurensi 10 klik paralel (`TC-05`) dengan 0 *double payout*.

### Minggu 3 — Anti-Ghosting, Dispute Center & Hardening
- [ ] Bangun `POST /api/tx/[code]/dispute` + *alert* Discord/Telegram Admin.
- [ ] Bangun Dashboard `/admin` (antrean sengketa, Force Release/Refund, Retry Payout, Blacklist, widget rekonsiliasi).
- [ ] Pasang Cron `/api/cron/auto-release` (tiap 10 menit) & Upstash Redis *rate limiting*.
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
