# Arsitektur Sistem — RekberFlow

## 1. Topologi Cloud

```mermaid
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
```

## 2. Strict State Machine

```mermaid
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
```

## 3. Strategi Konkurensi & Pemisahan Status
1. **Pessimistic Row Locking:** Jika Buyer menekan **Done** tepat bersamaan dengan *cron* `auto-release`, `SELECT ... FOR UPDATE` di PostgreSQL RPC memaksa proses kedua menunggu hingga proses pertama `COMMIT`. Saat proses kedua membaca baris tersebut, status sudah `COMPLETED` sehingga langsung berhenti (0 *double payout*).
2. **Pemisahan `status` vs `payout_status`:** Status bisnis transaksi (`COMPLETED`/`REFUNDED`) terpisah dari status transfer bank (`NOT_STARTED` -> `PROCESSING` -> `SUCCEEDED` / `FAILED`). Jika bank gangguan, status bisnis tetap terkunci agar tidak terjadi pencairan ganda, sedangkan Admin bisa menjalankan **Retry Disbursement** pada transaksi berstatus `FAILED`.
3. **Jalur Migrasi ke Produksi:** MVP berjalan di Vercel + Supabase Free Tier (Rp0); saat *go-live* uang asli, pindahkan ke VPS Jakarta/Singapura (2–4 vCPU, 4 GB RAM, Docker + Easypanel), aktifkan Cloudflare WAF, backup database harian, dan monitoring Sentry/Uptime.
