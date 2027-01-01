# Spesifikasi UI/UX & States — RekberFlow

## 1. Prinsip Desain
- **Tema:** *Sleek Minimalist Dark* (latar `#09090b`, kartu `#18181b`, border `#27272a`, aksen sukses Emerald `#10b981`, peringatan Amber `#f59e0b`, bahaya/dispute Red `#ef4444`).
- **Kejelasan Angka:** Seluruh nominal Rupiah wajib memakai `tabular-nums` agar digit sejajar rapi.
- **Mobile-First:** Dioptimalkan untuk pembeli yang membuka link `/tx/RF-XXXX` dari browser HP (WhatsApp/Discord).

## 2. Peta Rute Halaman
| Rute | Akses | Fungsi Utama |
| :--- | :--- | :--- |
| `/` | Publik / User | Landing + Kalkulator Biaya Interaktif + Form Cepat Buat Room |
| `/auth` | Publik | Login & Registrasi (Supabase Auth) + redirect kembali ke `/tx/[code]` |
| `/dashboard` | User Login | Riwayat & daftar transaksi aktif (sebagai Seller / Buyer) |
| `/settings/payout` | User Login | Kelola rekening bank / e-wallet pencairan (`payout_accounts`) |
| `/tx/[code]` | Pihak Terkait & Admin | **Layar Inti:** Stepper, Ringkasan Escrow, Tombol Aksi, Checklist, & Immutable Chat |
| `/admin` | `ADMIN` Only | Antrean Sengketa, Monitor `PAYOUT_FAILED`, Rekonsiliasi Ledger, & Blacklist |

## 3. Wireframe Layar Inti: `/tx/[code]`

```text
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
```

## 4. Matriks Aksi UI per Status & Peran
| Status | Aksi **Seller** | Aksi **Buyer** | Chat |
| :--- | :--- | :--- | :--- |
| `PENDING_PAYMENT` | Salin Link + Countdown 2 jam | Gabung Room -> Bayar QRIS/VA | Terkunci |
| `FUNDED` | Tombol **Tandai Akun Dikirim** + Komplain | Menunggu pengiriman + Komplain | **Aktif** |
| `DELIVERED` | Pantau Countdown Auto-Release + Komplain | **Checklist 3 butir + Tombol Done** + Komplain | **Aktif** |
| `DISPUTED` | Banner merah *"Mediasi Admin — Timer Beku"* | Banner merah *"Mediasi Admin — Timer Beku"* | **Aktif (+Admin)** |
| `COMPLETED` | Status pencairan (`payout_status`) | Struk transaksi selesai | Read-only |
| `REFUNDED` | Banner dana dikembalikan ke Buyer | Status refund ke rekening Buyer | Read-only |
| `CANCELLED` | Banner kedaluwarsa | Banner link tidak berlaku | Nonaktif |

## 5. Edge Cases di UI
- **Anti Double-Submit:** Setiap tombol aksi finansial langsung berubah ke `disabled` + spinner saat diklik, dan membangkitkan `idempotencyKey` (UUID v4) baru per klik.
- **Status `PAYOUT_FAILED`:** Tampilkan pesan tenang ke user (*"Transaksi selesai! Pencairan sedang dalam penanganan prioritas tim kami — dana Anda 100% aman"*) tanpa menampilkan error mentah bank.
