import crypto from "crypto";
import { describe, expect, it } from "vitest";
import {
  executeDisbursement,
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

  it("menghasilkan kode RF-XXXXXX dan menormalisasi identifier blacklist", () => {
    const code = generateTxCode();
    expect(code).toMatch(/^RF-[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{6}$/);
    expect(normalizeIdentifier(" 0812-3456 7890 ")).toBe("081234567890");
    expect(normalizeIdentifier(" Penipu@Example.COM ")).toBe("penipu@example.com");
  });
});
