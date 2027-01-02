import Link from "next/link";
import { cn } from "@/lib/utils";

export function BrandMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 42 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={cn("h-7 w-auto shrink-0", className)}
    >
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M2 2H20V16.5H14.5L21 30H14.8L9 17.5V30H2V2ZM8 7.5V12.5H14.2V7.5H8Z"
        fill="#0B46C8"
      />
      <path
        d="M38 2H30.5L19.5 16L30.5 30H38L27 16L38 2Z"
        fill="#0B46C8"
      />
    </svg>
  );
}

export function Brand({ className, markOnly = false }: { className?: string; markOnly?: boolean }) {
  return (
    <Link
      href="/"
      aria-label="Rekberin — kembali ke beranda"
      className={cn(
        "inline-flex items-center gap-2 rounded-md focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary",
        className
      )}
    >
      <BrandMark className="h-6" />
      {!markOnly && (
        <span className="text-[19px] font-extrabold leading-none tracking-[-0.03em] text-[#0B46C8]">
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
