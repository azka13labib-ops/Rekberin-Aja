export function SandboxBanner() {
  const isSandbox = process.env.NEXT_PUBLIC_SANDBOX_MODE !== "false";
  if (!isSandbox) return null;

  return (
    <div className="flex h-8 w-full items-center justify-center border-b border-[#222225] bg-[#111113] px-4">
      <p className="truncate font-mono text-[11px] uppercase tracking-[0.08em] text-[#A1A1AA]">
        <span className="mr-2 inline-block h-1.5 w-1.5 rounded-full bg-[#F59E0B] align-middle" />
        MODE SANDBOX / SIMULASI — BUKAN TRANSAKSI UANG ASLI
      </p>
    </div>
  );
}
