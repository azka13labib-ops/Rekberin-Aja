# Rencana Pengujian & Matriks QA (Test Plan) — RekberFlow

Syarat rilis (*Go / No-Go*): **100% kasus uji P0 (Finansial & Keamanan) wajib LULUS.**

| ID | Prio | Kategori | Skenario Uji | Ekspektasi Hasil |
| :--- | :---: | :--- | :--- | :--- |
| **TC-01** | P0 | Kalkulasi | Hitung biaya untuk `50000`, `250000`, `1000000`, `10000000` di mode `BUYER/SELLER/SPLIT` | `buyer_total === seller_net + admin_fee`; `10000000` kena cap `50000` |
| **TC-02** | P0 | Validasi | Buat room nominal `49999` atau desimal `100000.5` | Ditolak HTTP `400` (`VALIDATION_ERROR`) |
| **TC-03** | P0 | Webhook | Kirim webhook `settlement` dengan `signature_key` palsu | Ditolak HTTP `401`; status tetap `PENDING_PAYMENT`; 0 baris *ledger* |
| **TC-04** | P0 | Idempotency | Kirim webhook `settlement` valid yang sama **3x beruntun** | Ke-1 -> `FUNDED` + 2 baris *ledger*; ke-2 & 3 -> HTTP `200` tanpa baris baru |
| **TC-05** | P0 | Concurrency | Kirim **10 request `POST /complete` paralel** pada 1 transaksi `DELIVERED` | Tepat 1 memicu `COMPLETED` & Disbursement; 9 sisanya `409`/idempotent; 0 *double payout* |
| **TC-06** | P0 | Immutability | Jalankan `UPDATE` / `DELETE` SQL pada `ledger_entries` & `transaction_messages` | PostgreSQL menolak dengan error `append-only` |
| **TC-07** | P0 | RBAC | User biasa menembak `POST /api/admin/disputes/:id/resolve` | Ditolak HTTP `403` (`FORBIDDEN`) |
| **TC-08** | P0 | Privacy/RLS | User C (pihak luar) mengakses chat transaksi `RF-XXXX` | Pesan kosong / terblokir RLS |
| **TC-09** | P0 | Blacklist | Rekening di `blacklisted_accounts` mencoba membuat room | Ditolak HTTP `403` (`BLACKLISTED`) |
| **TC-10** | P1 | Auto-Release | Set `auto_release_at` lewat 1 menit pada `DELIVERED` lalu panggil cron | Status berubah ke `COMPLETED` + jurnal keluar seimbang |
| **TC-11** | P1 | Dispute Freeze | Buka komplain saat `DELIVERED` lalu panggil cron `auto-release` | Transaksi **tidak cair** karena `DISPUTED` & `auto_release_at IS NULL` |
| **TC-12** | P1 | Payout Fail | Gunakan rekening diawali `0000` (fail simulator) lalu Buyer klik Done | Status `COMPLETED`, `payout_status = FAILED`, *alert* masuk ke Admin |
| **TC-13** | P0 | Rekonsiliasi | Jalankan Query 1 & Query 2 dari `03-LEDGER_ACCOUNTING.md` pasca semua tes | `discrepancy = 0` dan `variance = 0` |
