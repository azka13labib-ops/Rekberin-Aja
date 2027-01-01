# Kamus Istilah (Glossary) — RekberFlow

| Istilah | Kategori | Definisi Operasional |
| :--- | :--- | :--- |
| **Rekber / Midman (MC)** | Bisnis | Rekening Bersama / *Middleman*; pihak ketiga netral penahan dana hingga serah terima barang/akun selesai. |
| **Link-Based Escrow** | Produk | Rekber tanpa katalog publik; transaksi dibuka lewat tautan unik (`/tx/RF-XXXX`) yang dibagikan di WA/Discord/FB. |
| **Pay-in** | Fintech | Uang masuk dari pembeli melalui metode Payment Gateway (QRIS / Virtual Account). |
| **Disbursement (Pay-out)** | Fintech | Transfer dana otomatis dari Payment Gateway ke rekening penjual (saat selesai) atau pembeli (saat refund). |
| **Double-Entry Ledger** | Akuntansi | Pencatatan buku besar berpasangan (`DEBIT` & `CREDIT`) yang total selisihnya wajib selalu `0`. |
| **Idempotency Key** | Engineering | Kunci unik yang menjamin permintaan berulang (*retry* jaringan / klik ganda) hanya dieksekusi satu kali. |
| **Pessimistic Row Locking** | Engineering | Penguncian baris PostgreSQL (`SELECT ... FOR UPDATE`) agar transaksi paralel mengantre dan mencegah *race condition*. |
| **Immutable Audit Log** | Keamanan | Riwayat pesan, bukti, dan buku besar yang bersifat *append-only* (mustahil diubah/dihapus). |
| **Strict State Machine** | Engineering | Peta transisi status ketat yang melarang status melompat di luar alur resmi. |
| **Buyer Ghosting** | Risiko | Pembeli sudah mengamankan akun tetapi menghilang tanpa menekan **Done** sehingga dana penjual tertahan. |
| **Auto-Release** | Produk | Pencairan otomatis oleh *cron* setelah melewati `auto_release_at` tanpa komplain dari pembeli. |
| **Hackback (HB)** | Game Trading | Penjual menarik kembali akun game yang sudah dijual memakai email awal / bukti pembelian pertama / 2FA lama. |
| **Mode Hold Garansi** | Produk | Opsi penahanan dana selama 6/12/24 jam pasca serah terima untuk transaksi akun bernilai tinggi. |
| **Fee Bearer** | Bisnis | Pihak penanggung biaya layanan: `BUYER`, `SELLER`, atau `SPLIT` (50:50). |
