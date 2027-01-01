import Link from "next/link";
import { cn } from "@/lib/utils";

export function Brand({ className, markOnly = false }: { className?: string; markOnly?: boolean }) {
  return (
    <Link
      href="/"
      aria-label="Rekberin — kembali ke beranda"
      className={cn(
        "inline-flex items-center gap-2.5 rounded-md focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary",
        className
      )}
    >
      <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-primary font-mono text-[11px] font-bold tracking-tight text-primary-foreground">
        RK
      </span>
      {!markOnly && (
        <span className="text-[17px] font-bold leading-none tracking-[-0.02em] text-foreground">
          Rekberin
        </span>
      )}
    </Link>
  );
}

export function SandboxBadge({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-border bg-surface px-2.5 py-1 font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-muted-foreground",
        className
      )}
    >
      <span className="size-1.5 rounded-full bg-warning-accent" aria-hidden />
      Sandbox mode
    </span>
  );
}
