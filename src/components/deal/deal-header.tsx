"use client";

import Link from "next/link";
import { BadgeCheck, Clock3, Snowflake, TimerReset, Wallet } from "lucide-react";
import { Brand } from "@/components/brand";
import { CopyButton } from "@/components/copy-button";
import { useCountdown } from "@/hooks/use-countdown";
import { formatClock } from "@/lib/format";
import type { PayoutMode, TransactionStatus } from "@/types/escrow";

function TimerBadge({
  status,
  payoutMode,
  expiresAt,
  autoReleaseAt,
}: {
  status: TransactionStatus;
  payoutMode?: PayoutMode;
  expiresAt: string;
  autoReleaseAt: string | null;
}) {
  const paySeconds = useCountdown(status === "PENDING_PAYMENT" ? expiresAt : null);
  const releaseSeconds = useCountdown(status === "DELIVERED" ? autoReleaseAt : null);

  if (status === "PENDING_PAYMENT") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-warning/25 bg-warning-soft px-3 py-1.5 font-mono text-[11.5px] font-medium tabular-nums text-warning-strong">
        <Clock3 className="size-3.5" aria-hidden />
        {paySeconds && paySeconds > 0 ? `Bayar dalam ${formatClock(paySeconds)}` : "Pembayaran kedaluwarsa"}
      </span>
    );
  }

  if (status === "DELIVERED") {
    const isHold = payoutMode === "HOLD_GARANSI";
    return (
      <span
        className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 font-mono text-[11.5px] font-medium tabular-nums ${
          isHold
            ? "border-warning/25 bg-warning-soft text-warning-strong"
            : "border-border bg-surface text-foreground"
        }`}
        title={isHold ? "Masa Hold Garansi anti-hackback" : "Batas waktu auto-release"}
      >
        <TimerReset className={`size-3.5 ${isHold ? "text-warning-strong" : "text-primary"}`} aria-hidden />
        {isHold ? "Hold Garansi" : "Auto-Release"} {formatClock(releaseSeconds ?? 0, true)}
      </span>
    );
  }

  if (status === "DISPUTED") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-danger/20 bg-danger-soft px-3 py-1.5 font-mono text-[11.5px] font-medium text-danger-strong">
        <Snowflake className="size-3.5" aria-hidden />
        Timer dibekukan
      </span>
    );
  }

  if (status === "COMPLETED") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-success/25 bg-success-soft px-3 py-1.5 font-mono text-[11.5px] font-medium text-success-strong">
        <BadgeCheck className="size-3.5" aria-hidden />
        Dana dicairkan
      </span>
    );
  }

  if (status === "FUNDED") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-primary/15 bg-primary-soft px-3 py-1.5 font-mono text-[11.5px] font-medium text-primary-strong">
        <Wallet className="size-3.5" aria-hidden />
        Dana ditahan
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface px-3 py-1.5 font-mono text-[11.5px] font-medium text-muted-foreground">
      {status === "REFUNDED" ? "Dana dikembalikan" : "Dibatalkan"}
    </span>
  );
}

export function DealHeader({
  code,
  shareUrl,
  status,
  payoutMode,
  expiresAt,
  autoReleaseAt,
}: {
  code: string;
  shareUrl: string;
  status: TransactionStatus;
  payoutMode?: PayoutMode;
  expiresAt: string;
  autoReleaseAt: string | null;
}) {
  return (
    <header className="sticky top-0 z-40 border-b border-border bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/85">
      <div className="mx-auto flex h-14 w-full max-w-6xl items-center gap-3 px-4 sm:px-6">
        <Brand className="hidden sm:inline-flex" />
        <Brand markOnly className="sm:hidden" />
        <span className="hidden h-5 w-px bg-border md:block" aria-hidden />
        <div className="inline-flex items-center gap-0.5 rounded-lg border border-border bg-surface py-0.5 pl-2.5 pr-0.5">
          <span className="font-mono text-[11.5px] font-semibold tracking-wide tabular-nums text-foreground">
            {code}
          </span>
          <CopyButton value={shareUrl} iconOnly label="Salin link room" className="size-7 rounded-md border-0 bg-card" />
        </div>
        <div className="ml-auto flex min-w-0 items-center gap-2">
          <TimerBadge
            status={status}
            payoutMode={payoutMode}
            expiresAt={expiresAt}
            autoReleaseAt={autoReleaseAt}
          />
          <Link
            href="/dashboard"
            className="hidden rounded-lg px-2.5 py-1.5 text-[12.5px] font-medium text-muted-foreground transition-colors hover:bg-surface hover:text-foreground sm:inline-block"
          >
            Dasbor
          </Link>
        </div>
      </div>
    </header>
  );
}
