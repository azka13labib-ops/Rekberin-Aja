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

function getMidtransServerKey(): string {
  return process.env.PG_SERVER_KEY?.trim() || "";
}

function isProductionPg(): boolean {
  return process.env.PG_IS_PRODUCTION === "true";
}

export function isSandboxSimulator(): boolean {
  return getMidtransServerKey().length === 0;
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
  const serverKey = getMidtransServerKey();
  const appUrl =
    process.env.NEXT_PUBLIC_APP_URL?.replace(/\/$/, "") ||
    "http://localhost:3000";

  // Mode Simulator Lokal Otomatis jika PG_SERVER_KEY belum diisi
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
