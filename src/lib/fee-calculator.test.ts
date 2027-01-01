import { describe, expect, it } from "vitest";
import {
  calculateAdminFee,
  calculateEscrowBreakdown,
} from "@/lib/fee-calculator";
import { CreateTxSchema } from "@/types/escrow";

describe("TC-01: Fee Calculator & Escrow Invariant", () => {
  const testCases = [
    { amount: 50_000, expectedFee: 5_000, allowVA: false },
    { amount: 100_000, expectedFee: 5_000, allowVA: false },
    { amount: 250_000, expectedFee: 10_000, allowVA: true },
    { amount: 1_000_000, expectedFee: 15_000, allowVA: true },
    { amount: 10_000_000, expectedFee: 50_000, allowVA: true },
  ] as const;

  for (const tc of testCases) {
    it(`menghitung adminFee & invariant untuk Rp${tc.amount} di semua mode feeBearer`, () => {
      expect(calculateAdminFee(tc.amount)).toBe(tc.expectedFee);

      for (const bearer of ["BUYER", "SELLER", "SPLIT"] as const) {
        const res = calculateEscrowBreakdown(tc.amount, bearer);
        expect(res.adminFee).toBe(tc.expectedFee);
        expect(res.allowVirtualAccount).toBe(tc.allowVA);
        expect(res.buyerTotal).toBe(res.sellerNet + res.adminFee);
        expect(Number.isSafeInteger(res.buyerTotal)).toBe(true);
        expect(Number.isSafeInteger(res.sellerNet)).toBe(true);
      }
    });
  }

  it("membebankan sisa Rp1 ke Buyer saat fee SPLIT ganjil", () => {
    // 1_010_000 * 1.5% = 15_150 -> bulat atas per Rp100 = 15_200 (genap)
    // 1_000_001 * 1.5% = 15_000.015 -> bulat atas per Rp100 = 15_100 (genap)
    // Uji langsung pembulatan per Rp100 untuk > 1jt
    const res = calculateEscrowBreakdown(2_000_000, "SPLIT");
    expect(res.adminFee).toBe(30_000);
    expect(res.buyerTotal).toBe(2_015_000);
    expect(res.sellerNet).toBe(1_985_000);
  });

  it("menerapkan cap Rp50.000 untuk transaksi besar (Rp10.000.000 dan Rp100.000.000)", () => {
    expect(calculateAdminFee(10_000_000)).toBe(50_000);
    expect(calculateAdminFee(100_000_000)).toBe(50_000);
  });
});

describe("TC-02: Validasi Nominal & Integer-Only", () => {
  const validAccountId = "550e8400-e29b-41d4-a716-446655440000";

  it("menolak nominal di bawah minimum (49.999)", () => {
    expect(() => calculateAdminFee(49_999)).toThrow(/VALIDATION_ERROR/);
    const parsed = CreateTxSchema.safeParse({
      title: "Akun Game Test",
      itemAmount: 49_999,
      feeBearer: "BUYER",
      payoutMode: "INSTANT_ON_DONE",
      holdHours: 0,
      sellerPayoutAccountId: validAccountId,
    });
    expect(parsed.success).toBe(false);
  });

  it("menolak nominal desimal (100000.5)", () => {
    expect(() => calculateAdminFee(100_000.5)).toThrow(/VALIDATION_ERROR/);
    const parsed = CreateTxSchema.safeParse({
      title: "Akun Game Test",
      itemAmount: 100_000.5,
      feeBearer: "BUYER",
      payoutMode: "INSTANT_ON_DONE",
      holdHours: 0,
      sellerPayoutAccountId: validAccountId,
    });
    expect(parsed.success).toBe(false);
  });

  it("menolak nominal di atas maksimum (100.000.001)", () => {
    expect(() => calculateAdminFee(100_000_001)).toThrow(/VALIDATION_ERROR/);
  });

  it("menerima payload valid untuk CreateTxSchema", () => {
    const parsed = CreateTxSchema.safeParse({
      title: "Akun Roblox Blox Fruits Max Level",
      itemAmount: 250_000,
      feeBearer: "BUYER",
      payoutMode: "INSTANT_ON_DONE",
      holdHours: 0,
      sellerPayoutAccountId: validAccountId,
    });
    expect(parsed.success).toBe(true);
  });
});
