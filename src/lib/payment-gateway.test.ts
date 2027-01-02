import crypto from "crypto";
import { describe, expect, it } from "vitest";
import {
  executeDisbursement,
  verifyBankAccountInquiry,
  verifyMidtransSignature,
} from "@/lib/payment-gateway";
import { generateTxCode, normalizeIdentifier } from "@/lib/tx-code";

describe("TC-03 & TC-12: Payment Gateway Security & Simulator", () => {
  it("menerima signature SHA-512 Midtrans yang valid dan menolak signature palsu", () => {
    const serverKey = "SB-Mid-server-TESTKEY";
    const orderId = "RF-8X92KP-1700000000";
    const statusCode = "200";
    const grossAmount = "260000.00";

    const validSig = crypto
      .createHash("sha512")
      .update(`${orderId}${statusCode}${grossAmount}${serverKey}`)
      .digest("hex");

    expect(
      verifyMidtransSignature({
        orderId,
        statusCode,
        grossAmount,
        signatureKey: validSig,
        serverKeyOverride: serverKey,
      })
    ).toBe(true);

    expect(
      verifyMidtransSignature({
        orderId,
        statusCode,
        grossAmount,
        signatureKey: "0".repeat(128),
        serverKeyOverride: serverKey,
      })
    ).toBe(false);
  });

  it("menyimulasikan gagal disbursement untuk rekening diawali 0000 (TC-12)", async () => {
    const failRes = await executeDisbursement({
      payoutReferenceId: "PAYOUT-TEST-1",
      amount: 250_000,
      bankCode: "BCA",
      accountNumber: "0000123456",
      accountHolder: "Test Fail",
      txCode: "RF-TEST01",
    });
    expect(failRes.success).toBe(false);
    expect(failRes.errorMessage).toContain("0000");

    const okRes = await executeDisbursement({
      payoutReferenceId: "PAYOUT-TEST-2",
      amount: 250_000,
      bankCode: "BCA",
      accountNumber: "1234567890",
      accountHolder: "Test Ok",
      txCode: "RF-TEST02",
    });
    expect(okRes.success).toBe(true);
  });

  it("fail-closed pada mode produksi jika PG_IRIS_API_KEY belum diisi", async () => {
    const prevProd = process.env.PG_IS_PRODUCTION;
    const prevIris = process.env.PG_IRIS_API_KEY;
    try {
      process.env.PG_IS_PRODUCTION = "true";
      delete process.env.PG_IRIS_API_KEY;

      const res = await executeDisbursement({
        payoutReferenceId: "PAYOUT-PROD-1",
        amount: 250_000,
        bankCode: "BCA",
        accountNumber: "1234567890",
        accountHolder: "Prod Seller",
        txCode: "RF-PROD01",
      });
      expect(res.success).toBe(false);
      expect(res.errorMessage).toContain("PRODUCTION_DISBURSEMENT_NOT_CONFIGURED");
    } finally {
      if (prevProd === undefined) delete process.env.PG_IS_PRODUCTION;
      else process.env.PG_IS_PRODUCTION = prevProd;
      if (prevIris === undefined) delete process.env.PG_IRIS_API_KEY;
      else process.env.PG_IRIS_API_KEY = prevIris;
    }
  });

  it("memvalidasi format rekening bank dan e-wallet pada Account Inquiry", async () => {
    const badWallet = await verifyBankAccountInquiry({
      bankCode: "DANA",
      accountNumber: "12345678",
    });
    expect(badWallet.valid).toBe(false);

    const okWallet = await verifyBankAccountInquiry({
      bankCode: "DANA",
      accountNumber: "081234567890",
    });
    expect(okWallet.valid).toBe(true);

    const okBank = await verifyBankAccountInquiry({
      bankCode: "BCA",
      accountNumber: "1234567890",
    });
    expect(okBank.valid).toBe(true);
  });

  it("menghasilkan kode RF-XXXXXX dan menormalisasi identifier blacklist", () => {
    const code = generateTxCode();
    expect(code).toMatch(/^RF-[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{6}$/);
    expect(normalizeIdentifier(" 0812-3456 7890 ")).toBe("081234567890");
    expect(normalizeIdentifier(" Penipu@Example.COM ")).toBe("penipu@example.com");
  });
});
