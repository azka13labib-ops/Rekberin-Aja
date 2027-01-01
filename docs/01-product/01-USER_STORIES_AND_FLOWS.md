# User Stories, Acceptance Criteria & Sequence Flows

## 1. Diagram Alur Transaksi Normal (*Happy Path* + *Auto-Release*)

```mermaid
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
```

## 2. Diagram Alur Sengketa (*Dispute & Admin Mediation*)

```mermaid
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
```

---

## 3. Acceptance Criteria (Format Gherkin)

### US-101: Pembuatan Room oleh Seller
- **AC-101.1 (Sukses Split Fee):**
  - **Given** Seller login dan punya `payout_account` aktif yang bersih dari *blacklist*,
  - **When** Seller input nominal `350000` dengan `feeBearer: "SPLIT"`,
  - **Then** server menghitung `admin_fee = 10000`, `buyer_total = 355000`, `seller_net = 345000`, membuat invoice PG, dan mengembalikan `shareUrl`.
- **AC-101.2 (Nominal Terlalu Kecil):**
  - **Given** Seller input nominal `25000`,
  - **When** dikirim ke `POST /api/tx`,
  - **Then** ditolak HTTP `400` (`VALIDATION_ERROR`).
- **AC-101.3 (Rekening Terblokir):**
  - **Given** rekening Seller ada di `blacklisted_accounts`,
  - **When** dikirim ke `POST /api/tx`,
  - **Then** ditolak HTTP `403` (`BLACKLISTED`) tanpa membuat invoice PG.

### US-102: Buyer Gabung Room
- **AC-102.1 (Anti Self-Dealing):** Seller membuka link sendiri dan mencoba gabung sebagai Buyer -> ditolak HTTP `400` (`SAME_PARTY`).
- **AC-102.2 (Room Terisi):** Buyer B mencoba gabung ke room yang sudah memiliki Buyer A -> ditolak HTTP `409` (`ROOM_OCCUPIED`).

### US-201: Verifikasi Webhook Pembayaran
- **AC-201.1 (Valid):** Signature cocok & `gross_amount` tepat -> status `FUNDED`, 2 baris *ledger* tertulis, log sistem muncul di chat.
- **AC-201.2 (Retry Duplikat):** Webhook yang sama datang 3x -> panggilan ke-2 & ke-3 mengembalikan HTTP `200` (`already_processed: true`) tanpa jurnal tambahan.
- **AC-201.3 (Signature Palsu):** Signature tidak cocok -> ditolak HTTP `401` (`INVALID_SIGNATURE`).

### US-202: Checklist Wajib & Anti Double-Click Done
- **AC-202.1 (Checklist Belum Lengkap):** Tombol Done di UI nonaktif dan API menolak jika `checklistConfirmed !== true` (HTTP `400`).
- **AC-202.2 (Race Condition 5x Klik Paralel):** Tepat 1 eksekusi memicu `COMPLETED` & *Disbursement*; 4 sisanya mendapat respons idempotent / HTTP `409` dengan 0 *double payout*.

### US-203: Auto-Release & Dispute Freeze
- **AC-203.1 (Auto-Release):** Status `DELIVERED` dengan `auto_release_at <= NOW()` otomatis dicairkan saat cron berjalan.
- **AC-203.2 (Dispute Freeze):** Begitu komplain dibuka, `auto_release_at` menjadi `NULL` sehingga cron mustahil mencairkan dana selama mediasi berlangsung.
