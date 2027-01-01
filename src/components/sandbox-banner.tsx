export function SandboxBanner() {
  const isSandbox = process.env.NEXT_PUBLIC_SANDBOX_MODE !== "false";
  if (!isSandbox) return null;

  return (
    <div className="flex h-8 w-full items-center justify-center border-b border-warning/20 bg-warning-soft px-4">
      <p className="truncate font-mono text-[10.5px] font-medium uppercase tracking-[0.12em] text-warning-strong">
        <span className="mr-2 inline-block size-1.5 rounded-full bg-warning-accent align-middle" aria-hidden />
        Mode sandbox / simulasi — bukan transaksi uang asli
      </p>
    </div>
  );
}
