import { z } from "zod";

export const TRANSACTION_STATUSES = [
  "PENDING_PAYMENT",
  "FUNDED",
  "DELIVERED",
  "DISPUTED",
  "COMPLETED",
  "REFUNDED",
  "CANCELLED",
] as const;

export type TransactionStatus = (typeof TRANSACTION_STATUSES)[number];

export const PAYOUT_STATUSES = [
  "NOT_STARTED",
  "PROCESSING",
  "SUCCEEDED",
  "FAILED",
] as const;

export type PayoutStatus = (typeof PAYOUT_STATUSES)[number];

export const FEE_BEARERS = ["BUYER", "SELLER", "SPLIT"] as const;
export type FeeBearer = (typeof FEE_BEARERS)[number];

export const PAYOUT_MODES = ["INSTANT_ON_DONE", "HOLD_GARANSI"] as const;
export type PayoutMode = (typeof PAYOUT_MODES)[number];

export const DISPUTE_STATUSES = [
  "OPEN",
  "RESOLVED_RELEASE",
  "RESOLVED_REFUND",
] as const;
export type DisputeStatus = (typeof DISPUTE_STATUSES)[number];

export const BLACKLIST_IDENTIFIER_TYPES = [
  "BANK_ACCOUNT",
  "PHONE",
  "EMAIL",
] as const;
export type BlacklistIdentifierType =
  (typeof BLACKLIST_IDENTIFIER_TYPES)[number];

export type UserRole = "USER" | "ADMIN";

export const ALLOWED_TRANSITIONS: Record<
  TransactionStatus,
  readonly TransactionStatus[]
> = {
  PENDING_PAYMENT: ["FUNDED", "CANCELLED"],
  FUNDED: ["DELIVERED", "DISPUTED"],
  DELIVERED: ["COMPLETED", "DISPUTED"],
  DISPUTED: ["COMPLETED", "REFUNDED"],
  COMPLETED: [],
  REFUNDED: [],
  CANCELLED: [],
};

export function canTransition(
  from: TransactionStatus,
  to: TransactionStatus
): boolean {
  return ALLOWED_TRANSITIONS[from].includes(to);
}

export const MIN_ITEM_AMOUNT = 50_000;
export const MAX_ITEM_AMOUNT = 100_000_000;

export const CreateTxSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(3, "Judul transaksi minimal 3 karakter")
      .max(120, "Judul transaksi maksimal 120 karakter"),
    description: z
      .string()
      .trim()
      .max(1000, "Deskripsi maksimal 1000 karakter")
      .optional()
      .default(""),
    itemAmount: z
      .number({ invalid_type_error: "Nominal harus berupa angka bulat" })
      .int("Nominal wajib bilangan bulat (tanpa desimal)")
      .min(MIN_ITEM_AMOUNT, "Minimal transaksi adalah Rp50.000")
      .max(MAX_ITEM_AMOUNT, "Maksimal transaksi adalah Rp100.000.000"),
    feeBearer: z.enum(FEE_BEARERS),
    payoutMode: z.enum(PAYOUT_MODES).default("INSTANT_ON_DONE"),
    holdHours: z
      .union([z.literal(0), z.literal(6), z.literal(12), z.literal(24)])
      .default(0),
    sellerPayoutAccountId: z
      .string()
      .uuid("ID rekening pencairan tidak valid"),
  })
  .superRefine((data, ctx) => {
    if (data.payoutMode === "INSTANT_ON_DONE" && data.holdHours !== 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["holdHours"],
        message: "holdHours harus 0 untuk mode INSTANT_ON_DONE",
      });
    }
    if (data.payoutMode === "HOLD_GARANSI" && data.holdHours === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["holdHours"],
        message: "Pilih durasi hold (6, 12, atau 24 jam) untuk mode HOLD_GARANSI",
      });
    }
  });

export type CreateTxInput = z.infer<typeof CreateTxSchema>;

export const CompleteTxSchema = z.object({
  checklistConfirmed: z.literal(true, {
    errorMap: () => ({
      message: "Semua butir checklist serah terima wajib dicentang",
    }),
  }),
  idempotencyKey: z.string().uuid("idempotencyKey wajib UUID v4 yang valid"),
});

export type CompleteTxInput = z.infer<typeof CompleteTxSchema>;

export const DisputeTxSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(10, "Alasan komplain minimal 10 karakter")
    .max(2000, "Alasan komplain maksimal 2000 karakter"),
});

export type DisputeTxInput = z.infer<typeof DisputeTxSchema>;

export const ResolveDisputeSchema = z.object({
  decision: z.enum(["RESOLVED_RELEASE", "RESOLVED_REFUND"]),
  adminNotes: z
    .string()
    .trim()
    .min(20, "Catatan putusan admin minimal 20 karakter")
    .max(2000, "Catatan putusan admin maksimal 2000 karakter"),
  blacklistTarget: z
    .object({
      identifierType: z.enum(BLACKLIST_IDENTIFIER_TYPES),
      identifierValue: z.string().trim().min(3),
      reason: z.string().trim().min(5).max(500),
    })
    .optional(),
});

export type ResolveDisputeInput = z.infer<typeof ResolveDisputeSchema>;

export const CreatePayoutAccountSchema = z.object({
  bankCode: z
    .string()
    .trim()
    .min(2, "Kode bank/e-wallet wajib diisi")
    .max(20),
  accountNumber: z
    .string()
    .trim()
    .regex(/^[0-9]{5,25}$/, "Nomor rekening/e-wallet harus 5-25 digit angka"),
  accountHolder: z
    .string()
    .trim()
    .min(3, "Nama pemilik rekening minimal 3 karakter")
    .max(100),
  isDefault: z.boolean().optional().default(false),
});

export type CreatePayoutAccountInput = z.infer<typeof CreatePayoutAccountSchema>;

export interface EscrowTransaction {
  id: string;
  tx_code: string;
  title: string;
  description: string | null;
  seller_id: string;
  buyer_id: string | null;
  seller_payout_account_id: string;
  buyer_refund_account_id?: string | null;
  viewer_role?: "SELLER" | "BUYER";
  item_amount: number;
  admin_fee: number;
  buyer_total: number;
  seller_net: number;
  fee_bearer: FeeBearer;
  payout_mode: PayoutMode;
  hold_hours: number;
  status: TransactionStatus;
  payout_status: PayoutStatus;
  pg_reference_id: string | null;
  pg_payment_url: string | null;
  payout_reference_id: string | null;
  payout_error: string | null;
  expires_at: string;
  funded_at: string | null;
  delivered_at: string | null;
  auto_release_at: string | null;
  completed_at: string | null;
  refunded_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface TransactionMessage {
  id: string;
  transaction_id: string;
  sender_id: string | null;
  message: string;
  attachment_url: string | null;
  attachment_name: string | null;
  is_system_log: boolean;
  created_at: string;
}

export interface PayoutAccount {
  id: string;
  user_id: string;
  bank_code: string;
  account_number: string;
  account_holder: string;
  is_default: boolean;
  created_at: string;
}

export interface DisputeRecord {
  id: string;
  transaction_id: string;
  opened_by: string;
  reason: string;
  status: DisputeStatus;
  admin_notes: string | null;
  resolved_by: string | null;
  resolved_at: string | null;
  created_at: string;
  updated_at: string;
}
