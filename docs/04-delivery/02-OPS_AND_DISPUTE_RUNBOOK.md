# Operational & Dispute Mediation Runbook (SOP Admin)

## 1. SOP Mediasi Sengketa Akun Game (`status = DISPUTED`)
1. **Triage (< 2 Jam):** Buka *alert* Discord -> masuk `/admin` -> klik *Buka Room & Bukti*. Kirim pesan di chat: *"Admin RekberFlow hadir. Timer dibekukan. Seluruh komunikasi wajib di dalam room ini."*
2. **Pengumpulan Bukti (Batas 12 Jam):**
   - Klaim Buyer (sandi salah / spek tidak sesuai): wajib unggah *screen recording* tanpa potongan dari halaman login sampai pesan error muncul.
   - Klaim Seller (akun sudah diamankan Buyer): wajib unggah bukti email notifikasi perubahan sandi/email dari penerbit game (*Roblox, Moonton, Riot, HoYoverse*).
3. **Keputusan & Eksekusi:**
   | Kondisi Bukti | Putusan | Aksi Tambahan |
   | :--- | :--- | :--- |
   | Seller gagal beri data valid 12 jam / akun palsu | `RESOLVED_REFUND` (ke Buyer) | Masukkan rekening, HP, email Seller ke `blacklisted_accounts` |
   | Buyer terbukti sudah login & ganti email lalu mengada-ada | `RESOLVED_RELEASE` (ke Seller) | Masukkan email & HP Buyer ke `blacklisted_accounts` |
   | Sepakat batal baik-baik sebelum serah terima | `RESOLVED_REFUND` (ke Buyer) | Tanpa blacklist; catat kesepakatan di `admin_notes` |

## 2. SOP Penanganan Pencairan Gagal (`payout_status = FAILED`)
- **Gangguan Bank / PG Sementara:** Tunggu 15–30 menit, cek mutasi di dashboard PG (pastikan belum terkirim agar tidak dobel), lalu klik **Retry Disbursement** di `/admin`.
- **Nomor Rekening Salah / Tutup:** Minta penerima memperbarui rekening di `/settings/payout`, verifikasi nama pemilik rekening, lalu jalankan **Retry Disbursement**.

## 3. SOP Incident Response (Anomali Ledger `variance <> 0`)
1. Aktifkan *maintenance flag* pada endpoint pencairan otomatis untuk mencegah eskalasi.
2. Cocokkan `pg_reference_id` 24 jam terakhir antara tabel `transactions` dan mutasi asli di dashboard PG.
3. Jangan pernah mengedit `ledger_entries`; seluruh koreksi akuntansi resmi dilakukan melalui jurnal penyesuaian baru (*adjusting entry*).
