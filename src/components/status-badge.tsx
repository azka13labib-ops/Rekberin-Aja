import type { PayoutStatus, TransactionStatus } from "@/types/escrow";

const STATUS_META: Record<
  TransactionStatus,
  { label: string; dot: string; border: string; text: string }
> = {
  PENDING_PAYMENT: {
    label: "PENDING_PAYMENT",
    dot: "bg-[#A1A1AA]",
    border: "border-[#27272A]",
    text: "text-[#A1A1AA]",
  },
  FUNDED: {
    label: "FUNDED",
    dot: "bg-[#10B981]",
    border: "border-[#10B981]/30",
    text: "text-[#10B981]",
  },
  DELIVERED: {
    label: "DELIVERED",
    dot: "bg-[#3B82F6]",
    border: "border-[#3B82F6]/30",
    text: "text-[#3B82F6]",
  },
  DISPUTED: {
    label: "DISPUTED",
    dot: "bg-[#EF4444]",
    border: "border-[#EF4444]/30",
    text: "text-[#EF4444]",
  },
  COMPLETED: {
    label: "COMPLETED",
    dot: "bg-[#10B981]",
    border: "border-[#10B981]/30",
    text: "text-[#10B981]",
  },
  REFUNDED: {
    label: "REFUNDED",
    dot: "bg-[#F59E0B]",
    border: "border-[#F59E0B]/30",
    text: "text-[#F59E0B]",
  },
  CANCELLED: {
    label: "CANCELLED",
    dot: "bg-[#71717A]",
    border: "border-[#27272A]",
    text: "text-[#71717A]",
  },
};

export function StatusBadge({ status }: { status: TransactionStatus }) {
  const meta = STATUS_META[status];
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md border bg-[#111113] px-2 py-0.5 font-mono text-[11px] font-medium ${meta.border} ${meta.text}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${meta.dot}`} />
      {meta.label}
    </span>
  );
}

export function PayoutBadge({ status }: { status: PayoutStatus }) {
  const color =
    status === "SUCCEEDED"
      ? "text-[#10B981] border-[#10B981]/30"
      : status === "FAILED"
        ? "text-[#EF4444] border-[#EF4444]/30"
        : status === "PROCESSING"
          ? "text-[#F59E0B] border-[#F59E0B]/30"
          : "text-[#71717A] border-[#27272A]";

  return (
    <span
      className={`inline-flex items-center rounded-md border bg-[#111113] px-2 py-0.5 font-mono text-[11px] ${color}`}
    >
      PAYOUT: {status}
    </span>
  );
}
