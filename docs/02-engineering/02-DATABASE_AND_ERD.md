# Desain Database, ERD & Kontrak RPC — RekberFlow

## 1. Entity Relationship Diagram (ERD)

```mermaid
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
```

## 2. Constraint & Trigger Kritis
- `CONSTRAINT chk_distinct_parties CHECK (buyer_id IS NULL OR seller_id <> buyer_id)` pada `transactions`.
- Semua nominal memakai `BIGINT` dengan `CHECK (item_amount >= 50000)`.
- Trigger `BEFORE UPDATE OR DELETE` (`prevent_mutation()`) dipasang di `ledger_entries` dan `transaction_messages` agar mutasi historis mustahil dilakukan.

## 3. Partial Indexes untuk Performa
- `idx_tx_code` pada `transactions(tx_code)` — lookup halaman room.
- `idx_tx_auto_release` pada `transactions(status, auto_release_at) WHERE status = 'DELIVERED'` — scan *cron* super cepat.
- `idx_tx_expire` pada `transactions(status, expires_at) WHERE status = 'PENDING_PAYMENT'` — bersih-bersih room kedaluwarsa.
- `idx_disputes_open` pada `disputes(status) WHERE status = 'OPEN'` — antrean Admin.

## 4. Kontrak 3 Fungsi RPC Atomik (`SECURITY DEFINER`)
1. `mark_transaction_funded_with_lock(p_pg_ref TEXT, p_paid_amount BIGINT)` — Lock baris, cek idempotency, cocokkan nominal, ubah ke `FUNDED`, tulis 2 baris *ledger*, tambah system log.
2. `complete_transaction_with_lock(p_tx_id UUID, p_payout_ref TEXT, p_actor_note TEXT)` — Lock baris, validasi `DELIVERED/DISPUTED`, ubah ke `COMPLETED` + `payout_status = PROCESSING`, tulis jurnal keluar seimbang.
3. `refund_transaction_with_lock(p_tx_id UUID, p_refund_ref TEXT, p_actor_note TEXT)` — Lock baris, validasi `DISPUTED`, ubah ke `REFUNDED`, tulis jurnal pengembalian penuh ke Buyer.

## 5. Kebijakan Row Level Security (RLS)
- `users` & `payout_accounts`: hanya pemilik (`auth.uid()`).
- `transactions` & `transaction_messages`: hanya `seller_id`, `buyer_id`, atau `ADMIN` (mutasi status hanya via Server API / RPC).
- `ledger_entries` & `blacklisted_accounts`: tertutup dari publik, hanya diakses via `service_role` di server.
