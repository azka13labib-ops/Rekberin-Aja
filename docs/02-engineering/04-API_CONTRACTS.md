# Kontrak REST API — RekberFlow

Format respons standar di semua endpoint `/api/*`:
```json
// Sukses
{ "ok": true, "data": {} }

// Error
{ "ok": false, "error": { "code": "ERROR_CODE", "message": "Pesan ramah pengguna", "details": {} } }
```

## 1. Daftar Endpoint
| Method | Endpoint | Auth | Rate Limit | Fungsi |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/tx` | User JWT | 60/mnt | Daftar transaksi milik user login |
| `POST` | `/api/tx` | User JWT | 10/mnt | Buat room baru + invoice PG |
| `GET` | `/api/tx/[code]` | Session/Party | 60/mnt | Detail room & pesan *immutable* |
| `POST` | `/api/tx/[code]` | User JWT | 10/mnt | Buyer gabung ke room |
| `POST` | `/api/webhooks/pg` | PG Signature | Signed | Verifikasi bayar dari Midtrans/Xendit |
| `POST` | `/api/tx/[code]/deliver` | Seller JWT | 10/mnt | Seller tandai akun diserahkan |
| `POST` | `/api/tx/[code]/complete` | Buyer JWT | 10/mnt | Buyer konfirmasi checklist & klik Done |
| `POST` | `/api/tx/[code]/dispute` | Party JWT | 5/mnt | Buka komplain & bekukan timer |
| `POST` | `/api/admin/disputes/[id]/resolve` | Admin JWT | 30/mnt | Putusan Admin + opsi Blacklist |
| `POST` | `/api/admin/payouts/[code]/retry` | Admin JWT | 10/mnt | Retry Disbursement yang gagal |
| `GET` | `/api/cron/auto-release` | `CRON_SECRET` | Internal | Auto-expire & auto-release |

## 2. Contoh Payload Inti

### `POST /api/tx` (Request -> Response 201)
```json
// Request
{
  "title": "Akun Roblox Blox Fruits Max Level",
  "itemAmount": 250000,
  "feeBearer": "BUYER",
  "payoutMode": "INSTANT_ON_DONE",
  "holdHours": 0,
  "sellerPayoutAccountId": "550e8400-e29b-41d4-a716-446655440000"
}

// Response 201
{
  "ok": true,
  "data": {
    "tx_code": "RF-8X92KP",
    "shareUrl": "https://rekberflow.id/tx/RF-8X92KP",
    "item_amount": 250000,
    "admin_fee": 10000,
    "buyer_total": 260000,
    "seller_net": 250000,
    "status": "PENDING_PAYMENT",
    "pg_payment_url": "https://app.sandbox.midtrans.com/snap/v2/vtweb/..."
  }
}
```

### `POST /api/tx/[code]/complete` (Request)
```json
{
  "checklistConfirmed": true,
  "idempotencyKey": "c7c9e667-7425-40de-944b-e07fc1f90ae7"
}
```

### `POST /api/admin/disputes/[id]/resolve` (Request)
```json
{
  "decision": "RESOLVED_REFUND",
  "adminNotes": "Bukti video login buyer menunjukkan sandi salah dan seller tidak merespons 12 jam.",
  "blacklistTarget": {
    "identifierType": "BANK_ACCOUNT",
    "identifierValue": "1234567890",
    "reason": "Penipuan akun game pada transaksi RF-8X92KP"
  }
}
```

## 3. Katalog Kode Error
| HTTP | Code | Makna |
| :--- | :--- | :--- |
| `400` | `VALIDATION_ERROR` | Input gagal validasi Zod |
| `400` | `SAME_PARTY` | Seller mencoba jadi Buyer di room sendiri |
| `401` | `UNAUTHORIZED` / `INVALID_SIGNATURE` | Belum login atau signature webhook salah |
| `403` | `FORBIDDEN` / `BLACKLISTED` | Bukan pihak sah/Admin, atau akun/rekening diblokir |
| `404` | `NOT_FOUND` | Kode transaksi atau ID dispute tidak ditemukan |
| `409` | `INVALID_STATE` / `ROOM_OCCUPIED` / `COMPLETE_CONFLICT` | Pelanggaran state machine atau request paralel |
| `429` | `RATE_LIMITED` | Melebihi batas permintaan per menit |
