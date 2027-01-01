# Spesifikasi Akuntansi Double-Entry Ledger — RekberFlow

## 1. Bagan Akun (*Chart of Accounts*)
| Kode Akun | Tipe | Makna |
| :--- | :--- | :--- |
| `PG_CLEARING` | Aset (Kas di PG) | Uang masuk dari pembeli (`DEBIT`) dan keluar saat *disbursement* (`CREDIT`). |
| `ESCROW_POOL` | Kewajiban | Dana titipan aktif milik pengguna yang sedang ditahan selama transaksi berjalan. |
| `PLATFORM_FEE` | Pendapatan | Pendapatan kotor biaya layanan yang baru diakui saat transaksi `COMPLETED`. |

## 2. Contoh Jurnal (T-Accounts)

### Skenario A: Biaya Ditanggung Buyer (Barang Rp250.000, Fee Rp10.000 -> Total Rp260.000)
1. **Event `FUNDED`:**
   - `DEBIT  PG_CLEARING   Rp260.000` (key: `funded:RF-XXXX:pg_in`)
   - `CREDIT ESCROW_POOL   Rp260.000` (key: `funded:RF-XXXX:escrow_in`)
2. **Event `COMPLETED`:**
   - `DEBIT  ESCROW_POOL   Rp260.000` (key: `PAYOUT-RF-XXXX:escrow_out`)
   - `CREDIT PG_CLEARING   Rp250.000` (key: `PAYOUT-RF-XXXX:seller_out`)
   - `CREDIT PLATFORM_FEE  Rp10.000`  (key: `PAYOUT-RF-XXXX:platform_fee`)
   *Hasil: `ESCROW_POOL = 0`; sisa kas di `PG_CLEARING (Rp10.000) === PLATFORM_FEE (Rp10.000)`.*

### Skenario B: Dispute Refund Penuh ke Buyer (`REFUNDED`)
1. **Event `FUNDED`:** `DEBIT PG_CLEARING Rp260.000` / `CREDIT ESCROW_POOL Rp260.000`.
2. **Event `REFUNDED`:** `DEBIT ESCROW_POOL Rp260.000` / `CREDIT PG_CLEARING Rp260.000`.
   *Hasil: `ESCROW_POOL = 0`, `PG_CLEARING = 0`, `PLATFORM_FEE = 0`.*

## 3. Query SQL Rekonsiliasi Harian (Audit Kesehatan)

### Query 1 — Cek Selisih Debit vs Kredit per Transaksi (Wajib 0 Baris)
```sql
SELECT
  transaction_id,
  SUM(CASE WHEN direction = 'DEBIT'  THEN amount ELSE 0 END) AS total_debit,
  SUM(CASE WHEN direction = 'CREDIT' THEN amount ELSE 0 END) AS total_credit,
  SUM(CASE WHEN direction = 'DEBIT'  THEN amount ELSE -amount END) AS discrepancy
FROM public.ledger_entries
GROUP BY transaction_id
HAVING SUM(CASE WHEN direction = 'DEBIT' THEN amount ELSE -amount END) <> 0;
```

### Query 2 — Cek Total Escrow Ledger vs Transaksi Aktif (Wajib `variance = 0`)
```sql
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
```
