# Aturan Bisnis (Business Rules) — RekberFlow

## 1. Struktur Biaya Admin & Margin (Skema v1.0: All-In Tiered)

### Estimasi Modal Payment Gateway (Indonesia)
- **Pay-in QRIS:** ~0,7% dari total bayar Buyer.
- **Pay-in Virtual Account:** Flat Rp3.000 – Rp4.500 per transaksi.
- **Pay-out / Disbursement API:** Flat Rp2.500 – Rp4.500 per pencairan.

### Tabel Tarif Biaya Admin RekberFlow
| Rentang Harga Barang (`item_amount`) | Biaya Admin (`admin_fee`) | Aturan Metode Bayar | Estimasi Modal PG | Estimasi Profit Bersih |
| :--- | :--- | :--- | :--- | :--- |
| Rp50.000 – Rp100.000 | **Rp5.000** (flat) | Wajib QRIS (VA dimatikan) | Rp2.850 – Rp3.200 | Rp1.800 – Rp2.150 |
| Rp100.001 – Rp500.000 | **Rp10.000** (flat) | QRIS / VA | Rp3.200 – Rp6.500 | Rp3.500 – Rp6.800 |
| Rp500.001 – Rp1.000.000 | **Rp15.000** (flat) | VA lebih hemat | Rp6.500 – Rp8.500 | Rp6.500 – Rp8.500 |
| > Rp1.000.000 | **1,5%** (bulat atas per Rp100, **Cap Rp50.000**) | VA / QRIS | Rp6.500 – Rp9.000 | Rp6.000 – Rp41.000 |

> **Aturan Proteksi Margin (BR-01):** Untuk transaksi `<= Rp100.000`, opsi Virtual Account (biaya flat Rp4.000) dimatikan di *checkout*—hanya QRIS yang aktif—supaya margin tidak pernah minus.

---

## 2. Rumus Pembagian Biaya (`fee_bearer`)
Wajib mematuhi invariant: `buyer_total === seller_net + admin_fee`.

| `fee_bearer` | Rumus `buyer_total` | Rumus `seller_net` | Pembulatan Ganjil |
| :--- | :--- | :--- | :--- |
| `BUYER` | `item_amount + admin_fee` | `item_amount` | N/A |
| `SELLER` | `item_amount` | `item_amount - admin_fee` | N/A |
| `SPLIT` | `item_amount + (admin_fee - floor(admin_fee / 2))` | `item_amount - floor(admin_fee / 2)` | Sisa Rp1 ke Buyer |

---

## 3. Batasan Nominal & Waktu (*Limits & Timers*)
- **Minimal Transaksi:** Rp50.000.
- **Maksimal Transaksi:** Rp100.000.000 per room.
- **Auto-Expire (`PENDING_PAYMENT`):** 2 jam sejak room dibuat.
- **Auto-Release Default (Anti-Ghosting):** 24 jam sejak Seller klik *Tandai Dikirim* (`DELIVERED`).
- **Mode Hold Garansi Anti-HB:** Opsi 6, 12, atau 24 jam.
- **Batas Lampiran Bukti:** 5 MB per file (`image/jpeg`, `image/png`, `image/webp`, `application/pdf`).

---

## 4. Kebijakan Sengketa, SLA & Blacklist
1. **Jendela Komplain:** Hanya valid saat `FUNDED` atau `DELIVERED`. Setelah `COMPLETED` (Buyer sudah centang *checklist* & klik Done), transaksi final secara dana; laporan *hackback* pasca-selesai tetap diproses untuk pemblokiran permanen pelaku di `blacklisted_accounts`.
2. **Standar Bukti Utama:** Hanya pesan & lampiran di dalam *Immutable Room* RekberFlow yang diakui sebagai bukti primer. Chat WA/Discord hanya bukti pendukung.
3. **Target SLA Admin:** Respons pertama < 2 jam (08.00–22.00 WIB); putusan final maksimal 1x24 jam setelah bukti lengkap.
4. **Normalisasi Blacklist:** Pengenal (`BANK_ACCOUNT`, `PHONE`, `EMAIL`) disimpan dalam format `trim().toLowerCase()` tanpa spasi/tanda hubung agar tidak bisa diakali variasi spasi.

---

## 5. Batasan Legalitas (Indonesia)
- **MVP Sandbox:** Wajib menampilkan banner jelas *"MODE SANDBOX / SIMULASI — BUKAN TRANSAKSI UANG ASLI"*.
- **Produksi (Uang Asli):** Dilarang menyimpan saldo mengendap (*e-wallet*); seluruh dana wajib menumpang jalur Payment Gateway berizin Bank Indonesia (*Accept Payment + Disbursement*), dengan badan usaha minimal **PT Perorangan** (AHU) dan pendaftaran **PSE Komdigi**.
