import { cn } from "@/lib/utils";
import type { PayoutStatus, TransactionStatus } from "@/types/escrow";

export type PillTone = "neutral" | "primary" | "success" | "warning" | "danger";

const TONES: Record<PillTone, string> = {
  neutral: "border-border bg-surface text-muted-foreground",
  primary: "border-primary/15 bg-primary-soft text-primary-strong",
  success: "border-success/20 bg-success-soft text-success-strong",
  warning: "border-warning/20 bg-warning-soft text-warning-strong",
  danger: "border-danger/20 bg-danger-soft text-danger-strong",
};

export function StatusPill({
  tone = "neutral",
  children,
  dot = true,
  className,
}: {
  tone?: PillTone;
  children: React.ReactNode;
  dot?: boolean;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-[3px] text-[10.5px] font-semibold uppercase tracking-[0.07em]",
        TONES[tone],
        className
      )}
    >
      {dot && <span className="size-1.5 rounded-full bg-current" aria-hidden />}
      {children}
    </span>
  );
}

const STATUS_META: Record<TransactionStatus, { label: string; tone: PillTone }> = {
  PENDING_PAYMENT: { label: "Menunggu bayar", tone: "warning" },
  FUNDED: { label: "Dana ditahan", tone: "primary" },
  DELIVERED: { label: "Dikirim", tone: "primary" },
  DISPUTED: { label: "Sengketa", tone: "danger" },
  COMPLETED: { label: "Selesai", tone: "success" },
  REFUNDED: { label: "Refund", tone: "neutral" },
  CANCELLED: { label: "Dibatalkan", tone: "neutral" },
};

export function StatusBadge({ status, className }: { status: TransactionStatus; className?: string }) {
  const meta = STATUS_META[status] ?? { label: status, tone: "neutral" as PillTone };
  return (
    <StatusPill tone={meta.tone} className={className}>
      {meta.label}
    </StatusPill>
  );
}

const PAYOUT_META: Record<PayoutStatus, { label: string; tone: PillTone }> = {
  NOT_STARTED: { label: "Belum dicairkan", tone: "neutral" },
  PROCESSING: { label: "Diproses", tone: "warning" },
  SUCCEEDED: { label: "Cair", tone: "success" },
  FAILED: { label: "Gagal", tone: "danger" },
};

export function PayoutBadge({ status, className }: { status: PayoutStatus; className?: string }) {
  const meta = PAYOUT_META[status] ?? { label: status, tone: "neutral" as PillTone };
  return (
    <StatusPill tone={meta.tone} className={className}>
      {meta.label}
    </StatusPill>
  );
}
