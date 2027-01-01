import {
  MAX_ITEM_AMOUNT,
  MIN_ITEM_AMOUNT,
  type FeeBearer,
} from "@/types/escrow";

export interface EscrowBreakdown {
  itemAmount: number;
  adminFee: number;
  buyerTotal: number;
  sellerNet: number;
  feeBearer: FeeBearer;
  allowVirtualAccount: boolean;
}

const ADMIN_FEE_CAP = 50_000;

/**
 * Menghitung biaya admin & pembagian escrow secara deterministik menggunakan integer Rupiah.
 * Aturan sesuai docs/01-product/02-BUSINESS_RULES.md:
 * - Rp50.000 - Rp100.000   : Rp5.000 (QRIS only, VA dimatikan)
 * - Rp100.001 - Rp500.000  : Rp10.000
 * - Rp500.001 - Rp1.000.000: Rp15.000
 * - > Rp1.000.000          : 1.5% bulat atas per Rp100, cap Rp50.000
 */
export function calculateAdminFee(itemAmount: number): number {
  if (!Number.isSafeInteger(itemAmount)) {
    throw new Error("VALIDATION_ERROR: itemAmount wajib bilangan bulat");
  }
  if (itemAmount < MIN_ITEM_AMOUNT || itemAmount > MAX_ITEM_AMOUNT) {
    throw new Error(
      `VALIDATION_ERROR: itemAmount harus antara Rp${MIN_ITEM_AMOUNT.toLocaleString("id-ID")} dan Rp${MAX_ITEM_AMOUNT.toLocaleString("id-ID")}`
    );
  }

  if (itemAmount <= 100_000) {
    return 5_000;
  }
  if (itemAmount <= 500_000) {
    return 10_000;
  }
  if (itemAmount <= 1_000_000) {
    return 15_000;
  }

  // 1.5% = 15 / 1000, bulat atas per Rp100 => ceil((itemAmount * 15) / 100_000) * 100
  const feeUnits = Math.ceil((itemAmount * 15) / 100_000);
  return Math.min(ADMIN_FEE_CAP, feeUnits * 100);
}

export function calculateEscrowBreakdown(
  itemAmount: number,
  feeBearer: FeeBearer
): EscrowBreakdown {
  const adminFee = calculateAdminFee(itemAmount);

  let buyerTotal: number;
  let sellerNet: number;

  if (feeBearer === "BUYER") {
    buyerTotal = itemAmount + adminFee;
    sellerNet = itemAmount;
  } else if (feeBearer === "SELLER") {
    buyerTotal = itemAmount;
    sellerNet = itemAmount - adminFee;
  } else {
    // SPLIT: sisa Rp1 (jika ganjil) dibebankan ke Buyer
    const sellerShare = Math.floor(adminFee / 2);
    const buyerShare = adminFee - sellerShare;
    buyerTotal = itemAmount + buyerShare;
    sellerNet = itemAmount - sellerShare;
  }

  if (buyerTotal !== sellerNet + adminFee) {
    throw new Error("INVARIANT_VIOLATION: buyerTotal !== sellerNet + adminFee");
  }

  return {
    itemAmount,
    adminFee,
    buyerTotal,
    sellerNet,
    feeBearer,
    allowVirtualAccount: itemAmount > 100_000,
  };
}

export function formatRupiah(amount: number): string {
  return `Rp${amount.toLocaleString("id-ID")}`;
}
