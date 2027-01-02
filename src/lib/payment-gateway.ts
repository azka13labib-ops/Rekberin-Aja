import crypto from "crypto";

export interface CreateSnapInvoiceParams {
  orderId: string;
  grossAmount: number;
  title: string;
  allowVirtualAccount: boolean;
  customerEmail?: string;
  customerName?: string;
  txCode: string;
}

export interface SnapInvoiceResult {
  pgReferenceId: string;
  paymentUrl: string;
  isSimulator: boolean;
}

export interface DisbursementParams {
  payoutReferenceId: string;
  amount: number;
  bankCode: string;
  accountNumber: string;
  accountHolder: string;
  txCode: string;
}

export interface DisbursementResult {
  success: boolean;
  providerReferenceId: string;
  errorMessage?: string;
  isSimulator: boolean;
}

function getXenditSecretKey(): string {
  return process.env.XENDIT_SECRET_KEY?.trim() || "";
}

function getMidtransServerKey(): string {
  return process.env.PG_SERVER_KEY?.trim() || "";
}

export function isXenditConfigured(): boolean {
  return getXenditSecretKey().length > 0;
}

function isProductionPg(): boolean {
  return process.env.PG_IS_PRODUCTION === "true";
}

export function isSandboxSimulator(): boolean {
  return !isXenditConfigured() && getMidtransServerKey().length === 0;
}

/**
 * Verifikasi Xendit webhook callback token (header `x-callback-token`)
 * menggunakan crypto.timingSafeEqual.
 */
export function verifyXenditCallbackToken(
  receivedToken: string | null,
  expectedOverride?: string
): boolean {
  const expected = expectedOverride ?? process.env.XENDIT_WEBHOOK_TOKEN?.trim() ?? "";
  if (!expected || !receivedToken) {
    return false;
  }
  const expectedBuf = Buffer.from(expected, "utf8");
  const receivedBuf = Buffer.from(receivedToken.trim(), "utf8");
  if (expectedBuf.length !== receivedBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(expectedBuf, receivedBuf);
}

export interface XenditInvoiceStatus {
  id: string;
  external_id: string;
  status: string;
  amount: number;
  paid_amount?: number;
  invoice_url?: string;
}

/**
 * Cek status invoice langsung ke Xendit API (server-to-server)
 * untuk verifikasi anti-spoofing dan sinkronisasi di localhost.
 */
export async function getXenditInvoiceByExternalId(
  externalId: string
): Promise<XenditInvoiceStatus | null> {
  const secretKey = getXenditSecretKey();
  if (!secretKey) return null;

  const authHeader = Buffer.from(`${secretKey}:`).toString("base64");
  const url = `https://api.xendit.co/v2/invoices?external_id=${encodeURIComponent(externalId)}&limit=1`;

  const res = await fetch(url, {
    method: "GET",
    headers: {
      Accept: "application/json",
      Authorization: `Basic ${authHeader}`,
    },
    cache: "no-store",
  });

  if (!res.ok) return null;
  const rows = (await res.json()) as XenditInvoiceStatus[];
  if (!Array.isArray(rows) || rows.length === 0) return null;
  return rows[0] ?? null;
}

function mapBankCodeToXenditChannel(bankCode: string): string {
  const code = bankCode.trim().toUpperCase();
  const map: Record<string, string> = {
    BCA: "ID_BCA",
    BNI: "ID_BNI",
    BRI: "ID_BRI",
    MANDIRI: "ID_MANDIRI",
    PERMATA: "ID_PERMATA",
    BSI: "ID_BSI",
    CIMB: "ID_CIMB",
    SEABANK: "ID_SEABANK",
    JAGO: "ID_JAGO",
    DANA: "ID_DANA",
    OVO: "ID_OVO",
    GOPAY: "ID_GOPAY",
    SHOPEEPAY: "ID_SHOPEEPAY",
    LINKAJA: "ID_LINKAJA",
  };
  return map[code] ?? (code.startsWith("ID_") ? code : `ID_${code}`);
}

/**
 * Verifikasi signature Midtrans webhook:
 * SHA-512(order_id + status_code + gross_amount + server_key)
 * Menggunakan crypto.timingSafeEqual untuk mencegah timing attack.
 */
export function verifyMidtransSignature(params: {
  orderId: string;
  statusCode: string;
  grossAmount: string;
  signatureKey: string;
  serverKeyOverride?: string;
}): boolean {
  const serverKey =
    params.serverKeyOverride ??
    (getMidtransServerKey() || "rekberin-local-sandbox-key");

  const payload = `${params.orderId}${params.statusCode}${params.grossAmount}${serverKey}`;
  const expectedHex = crypto
    .createHash("sha512")
    .update(payload)
    .digest("hex");

  const expectedBuf = Buffer.from(expectedHex, "utf8");
  const receivedBuf = Buffer.from(params.signatureKey.toLowerCase(), "utf8");

  if (expectedBuf.length !== receivedBuf.length) {
    return false;
  }

  return crypto.timingSafeEqual(expectedBuf, receivedBuf);
}

export async function createSnapInvoice(
  params: CreateSnapInvoiceParams
): Promise<SnapInvoiceResult> {
  const xenditKey = getXenditSecretKey();
  const serverKey = getMidtransServerKey();
  const appUrl =
    process.env.NEXT_PUBLIC_APP_URL?.replace(/\/$/, "") ||
    "http://localhost:3000";

  // Prioritas 1: Xendit Invoice API v2 (Sandbox & Production menggunakan endpoint sama, dibedakan dari prefix key)
  if (xenditKey) {
    const authHeader = Buffer.from(`${xenditKey}:`).toString("base64");
    const paymentMethods = params.allowVirtualAccount
      ? ["QRIS", "OVO", "DANA", "SHOPEEPAY", "LINKAJA", "BCA", "BNI", "BRI", "MANDIRI", "PERMATA"]
      : ["QRIS", "OVO", "DANA", "SHOPEEPAY", "LINKAJA"];

    try {
      const res = await fetch("https://api.xendit.co/v2/invoices", {
        method: "POST",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
          Authorization: `Basic ${authHeader}`,
        },
        body: JSON.stringify({
          external_id: params.orderId,
          amount: params.grossAmount,
          currency: "IDR",
          description: `Rekberin ${params.txCode} — ${params.title}`.slice(0, 250),
          payer_email: params.customerEmail || "buyer@rekberin.app",
          invoice_duration: 7200, // 2 jam (sesuai expires_at room)
          payment_methods: paymentMethods,
          success_redirect_url: `${appUrl}/tx/${params.txCode}?xendit_paid=1`,
          failure_redirect_url: `${appUrl}/tx/${params.txCode}`,
          customer: {
            given_names: params.customerName || "Buyer Rekberin",
            email: params.customerEmail || "buyer@rekberin.app",
          },
          items: [
            {
              name: params.title.slice(0, 100),
              quantity: 1,
              price: params.grossAmount,
            },
          ],
        }),
      });

      if (!res.ok) {
        const errText = await res.text();
        if (!isProductionPg()) {
          console.warn(
            `[payment-gateway] Xendit Sandbox error (${res.status}), fallback ke mode simulator:`,
            errText.slice(0, 200)
          );
          return {
            pgReferenceId: params.orderId,
            paymentUrl: `${appUrl}/tx/${params.txCode}?sim_pay=1`,
            isSimulator: true,
          };
        }
        throw new Error(`XENDIT_INVOICE_ERROR: ${res.status} ${errText}`);
      }

      const json = (await res.json()) as { invoice_url?: string };
      if (!json.invoice_url) {
        throw new Error("XENDIT_INVOICE_ERROR: invoice_url missing");
      }

      return {
        pgReferenceId: params.orderId,
        paymentUrl: json.invoice_url,
        isSimulator: false,
      };
    } catch (error) {
      if (!isProductionPg()) {
        console.warn(
          "[payment-gateway] Xendit Sandbox gagal dihubungi, fallback ke mode simulator:",
          error instanceof Error ? error.message : error
        );
        return {
          pgReferenceId: params.orderId,
          paymentUrl: `${appUrl}/tx/${params.txCode}?sim_pay=1`,
          isSimulator: true,
        };
      }
      throw error;
    }
  }

  // Mode Simulator Lokal Otomatis jika XENDIT_SECRET_KEY dan PG_SERVER_KEY belum diisi
  if (!serverKey) {
    return {
      pgReferenceId: params.orderId,
      paymentUrl: `${appUrl}/tx/${params.txCode}?sim_pay=1`,
      isSimulator: true,
    };
  }

  const baseUrl = isProductionPg()
    ? "https://app.midtrans.com/snap/v1/transactions"
    : "https://app.sandbox.midtrans.com/snap/v1/transactions";

  const enabledPayments = params.allowVirtualAccount
    ? ["gopay", "shopeepay", "other_qris", "bca_va", "bni_va", "bri_va", "permata_va"]
    : ["gopay", "shopeepay", "other_qris"];

  const authHeader = Buffer.from(`${serverKey}:`).toString("base64");

  const res = await fetch(baseUrl, {
    method: "POST",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
      Authorization: `Basic ${authHeader}`,
    },
    body: JSON.stringify({
      transaction_details: {
        order_id: params.orderId,
        gross_amount: params.grossAmount,
      },
      item_details: [
        {
          id: params.txCode,
          price: params.grossAmount,
          quantity: 1,
          name: params.title.slice(0, 50),
        },
      ],
      enabled_payments: enabledPayments,
      customer_details: {
        first_name: params.customerName || "Buyer Rekberin",
        email: params.customerEmail || "buyer@rekberin.local",
      },
      callbacks: {
        finish: `${appUrl}/tx/${params.txCode}`,
      },
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`MIDTRANS_SNAP_ERROR: ${res.status} ${errText}`);
  }

  const json = (await res.json()) as { redirect_url?: string };
  if (!json.redirect_url) {
    throw new Error("MIDTRANS_SNAP_ERROR: redirect_url missing");
  }

  return {
    pgReferenceId: params.orderId,
    paymentUrl: json.redirect_url,
    isSimulator: false,
  };
}

/**
 * Eksekusi disbursement (pencairan dana ke rekening Seller / refund ke Buyer).
 * - Mode produksi (PG_IS_PRODUCTION=true): FAIL-CLOSED jika kredensial Iris/Disbursement nyata tidak tersedia,
 *   agar sistem tidak pernah memalsukan SUCCEEDED pada transaksi uang asli.
 * - Mode sandbox/simulator: rekening diawali "0000" sengaja ditolak untuk uji TC-12.
 */
export async function executeDisbursement(
  params: DisbursementParams
): Promise<DisbursementResult> {
  const xenditKey = getXenditSecretKey();

  // Di mode sandbox, rekening diawali "0000" sengaja ditolak untuk uji TC-12 (PAYOUT_FAILED + retry)
  if (!isProductionPg() && params.accountNumber.startsWith("0000")) {
    return {
      success: false,
      providerReferenceId: params.payoutReferenceId,
      errorMessage:
        "SIMULATED_BANK_FAILURE: Rekening tujuan diawali 0000 ditolak simulator bank",
      isSimulator: !xenditKey,
    };
  }

  // Prioritas 1: Xendit Payouts API v2
  if (xenditKey) {
    const authHeader = Buffer.from(`${xenditKey}:`).toString("base64");
    try {
      const res = await fetch("https://api.xendit.co/v2/payouts", {
        method: "POST",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
          Authorization: `Basic ${authHeader}`,
          "Idempotency-key": params.payoutReferenceId,
        },
        body: JSON.stringify({
          reference_id: params.payoutReferenceId,
          channel_code: mapBankCodeToXenditChannel(params.bankCode),
          channel_properties: {
            account_holder_name: params.accountHolder,
            account_number: params.accountNumber,
          },
          amount: params.amount,
          description: `Rekberin payout ${params.txCode}`,
          currency: "IDR",
        }),
      });

      if (!res.ok) {
        const text = await res.text();
        if (!isProductionPg() && res.status === 403) {
          console.warn(
            "[payment-gateway] Xendit Sandbox Payout 403 (izin belum aktif), fallback ke simulator:",
            text.slice(0, 200)
          );
          return {
            success: true,
            providerReferenceId: `SIM-${params.payoutReferenceId}`,
            isSimulator: true,
          };
        }
        return {
          success: false,
          providerReferenceId: params.payoutReferenceId,
          errorMessage: `XENDIT_PAYOUT_ERROR: ${res.status} ${text.slice(0, 200)}`,
          isSimulator: false,
        };
      }

      const json = (await res.json()) as { id?: string };
      return {
        success: true,
        providerReferenceId: json.id ? `XND-${json.id}` : `XND-${params.payoutReferenceId}`,
        isSimulator: false,
      };
    } catch (error) {
      return {
        success: false,
        providerReferenceId: params.payoutReferenceId,
        errorMessage: `XENDIT_PAYOUT_NETWORK_ERROR: ${error instanceof Error ? error.message : "unknown"}`,
        isSimulator: false,
      };
    }
  }

  if (isProductionPg()) {
    const irisApiKey = process.env.PG_IRIS_API_KEY?.trim();
    if (!irisApiKey) {
      return {
        success: false,
        providerReferenceId: params.payoutReferenceId,
        errorMessage:
          "PRODUCTION_DISBURSEMENT_NOT_CONFIGURED: PG_IRIS_API_KEY belum dikonfigurasi untuk pencairan uang asli.",
        isSimulator: false,
      };
    }

    // Midtrans Iris Production Payout API
    const authHeader = Buffer.from(`${irisApiKey}:`).toString("base64");
    const irisUrl =
      process.env.PG_IRIS_BASE_URL?.trim() ||
      "https://app.midtrans.com/iris/api/v1/payouts";

    try {
      const res = await fetch(irisUrl, {
        method: "POST",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
          Authorization: `Basic ${authHeader}`,
          "X-Idempotency-Key": params.payoutReferenceId,
        },
        body: JSON.stringify({
          payouts: [
            {
              beneficiary_name: params.accountHolder,
              beneficiary_account: params.accountNumber,
              beneficiary_bank: params.bankCode.toLowerCase(),
              amount: String(params.amount),
              notes: `Rekberin ${params.txCode}`,
            },
          ],
        }),
      });

      if (!res.ok) {
        const text = await res.text();
        return {
          success: false,
          providerReferenceId: params.payoutReferenceId,
          errorMessage: `IRIS_API_ERROR: ${res.status} ${text.slice(0, 200)}`,
          isSimulator: false,
        };
      }

      return {
        success: true,
        providerReferenceId: `IRIS-${params.payoutReferenceId}`,
        isSimulator: false,
      };
    } catch (error) {
      return {
        success: false,
        providerReferenceId: params.payoutReferenceId,
        errorMessage: `IRIS_NETWORK_ERROR: ${error instanceof Error ? error.message : "unknown"}`,
        isSimulator: false,
      };
    }
  }

  if (params.accountNumber.startsWith("0000")) {
    return {
      success: false,
      providerReferenceId: params.payoutReferenceId,
      errorMessage:
        "SIMULATED_BANK_FAILURE: Rekening tujuan diawali 0000 ditolak simulator bank",
      isSimulator: true,
    };
  }

  return {
    success: true,
    providerReferenceId: `SIM-${params.payoutReferenceId}`,
    isSimulator: true,
  };
}

export interface AccountInquiryResult {
  valid: boolean;
  accountName?: string;
  reason?: string;
  isSimulator: boolean;
}

const EWALLET_CODES = new Set(["DANA", "OVO", "GOPAY", "SHOPEEPAY"]);

/**
 * Validasi nomor rekening / e-wallet (Account Inquiry).
 * - Jika PG_IRIS_API_KEY tersedia, memanggil Midtrans Iris account_validation API.
 * - Jika mode Sandbox/Simulator, memvalidasi format nomor bank/e-wallet Indonesia.
 */
export async function verifyBankAccountInquiry(params: {
  bankCode: string;
  accountNumber: string;
}): Promise<AccountInquiryResult> {
  const bank = params.bankCode.trim().toUpperCase();
  const num = params.accountNumber.trim();

  if (EWALLET_CODES.has(bank)) {
    if (!/^08[0-9]{8,12}$/.test(num)) {
      return {
        valid: false,
        reason: `Nomor ${bank} harus berupa nomor HP Indonesia (awalan 08, 10–14 digit).`,
        isSimulator: true,
      };
    }
  } else if (!/^[0-9]{8,16}$/.test(num)) {
    return {
      valid: false,
      reason: `Nomor rekening ${bank} harus 8–16 digit angka.`,
      isSimulator: true,
    };
  }

  const irisApiKey = process.env.PG_IRIS_API_KEY?.trim();
  if (!irisApiKey) {
    return {
      valid: true,
      accountName: num.startsWith("0000")
        ? "SIMULATOR FAIL TEST ACCOUNT"
        : `TERVERIFIKASI (${bank} ${num.slice(-4)})`,
      isSimulator: true,
    };
  }

  const authHeader = Buffer.from(`${irisApiKey}:`).toString("base64");
  const baseUrl =
    process.env.PG_IRIS_BASE_URL?.trim().replace(/\/payouts\/?$/, "") ||
    "https://app.midtrans.com/iris/api/v1";

  try {
    const res = await fetch(
      `${baseUrl}/account_validation?bank=${encodeURIComponent(bank.toLowerCase())}&account=${encodeURIComponent(num)}`,
      {
        method: "GET",
        headers: {
          Accept: "application/json",
          Authorization: `Basic ${authHeader}`,
        },
      }
    );

    if (!res.ok) {
      return {
        valid: false,
        reason: "Rekening tidak ditemukan pada sistem bank.",
        isSimulator: false,
      };
    }

    const json = (await res.json()) as { account_name?: string };
    if (!json.account_name) {
      return {
        valid: false,
        reason: "Nama pemilik rekening tidak ditemukan.",
        isSimulator: false,
      };
    }

    return {
      valid: true,
      accountName: json.account_name,
      isSimulator: false,
    };
  } catch {
    return {
      valid: false,
      reason: "Gagal menghubungi layanan Account Inquiry.",
      isSimulator: false,
    };
  }
}
