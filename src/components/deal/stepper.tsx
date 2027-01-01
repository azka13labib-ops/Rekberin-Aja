import { Check } from "lucide-react";
import { cn } from "@/lib/utils";

const STEPS = ["Dibuat", "Dibayar", "Dikirim", "Selesai"];

export function DealStepper({
  current,
  frozen = false,
  finished = false,
}: {
  current: number;
  frozen?: boolean;
  finished?: boolean;
}) {
  return (
    <ol className="grid grid-cols-4" aria-label="Tahapan transaksi">
      {STEPS.map((label, index) => {
        const done = index < current || finished;
        const active = index === current && !finished;
        const connectorFilled = index <= current || finished;

        return (
          <li key={label} className="relative flex flex-col items-center gap-1.5 text-center">
            {index > 0 && (
              <span
                aria-hidden
                className={cn(
                  "absolute left-[calc(-50%+12px)] top-[11px] h-0.5 w-[calc(100%-24px)] rounded-full",
                  connectorFilled ? (frozen && index === current ? "bg-danger/40" : "bg-primary") : "bg-border"
                )}
              />
            )}
            <span
              className={cn(
                "relative z-10 grid size-6 place-items-center rounded-full border font-mono text-[10px] font-semibold tabular-nums",
                done
                  ? "border-primary bg-primary text-primary-foreground"
                  : active && frozen
                    ? "border-danger bg-danger-soft text-danger-strong ring-4 ring-danger/10"
                    : active
                      ? "border-primary bg-card text-primary-strong ring-4 ring-primary/15"
                      : "border-border bg-card text-subtle-foreground"
              )}
            >
              {done ? <Check className="size-3.5" strokeWidth={3} aria-hidden /> : index + 1}
            </span>
            <span
              className={cn(
                "text-[11px] leading-tight sm:text-xs",
                active
                  ? frozen
                    ? "font-semibold text-danger-strong"
                    : "font-semibold text-foreground"
                  : done
                    ? "font-medium text-foreground"
                    : "text-subtle-foreground"
              )}
            >
              {label}
            </span>
            <span className="sr-only">{done ? "selesai" : active ? "tahap saat ini" : "belum"}</span>
          </li>
        );
      })}
    </ol>
  );
}
