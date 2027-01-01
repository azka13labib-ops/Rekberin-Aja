const TIERS = [
  { range: "Rp 50.000 – Rp 100.000", fee: "Rp 5.000", note: "QRIS" },
  { range: "Rp 100.001 – Rp 500.000", fee: "Rp 10.000", note: "QRIS / VA" },
  { range: "Rp 500.001 – Rp 1.000.000", fee: "Rp 15.000", note: "QRIS / VA" },
  { range: "Di atas Rp 1.000.000", fee: "1,5% · maks. Rp 50.000", note: "QRIS / VA" },
];

export function FeeSection() {
  return (
    <section id="tarif" className="scroll-mt-24 border-t border-border">
      <div className="mx-auto w-full max-w-6xl px-5 py-16 sm:px-8 lg:py-20">
        <div className="grid gap-8 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)] lg:gap-14">
          <div>
            <p className="font-mono text-[10.5px] font-medium uppercase tracking-[0.18em] text-muted-foreground">
              Tarif
            </p>
            <h2 className="mt-4 text-balance text-[28px] font-extrabold leading-[1.1] tracking-[-0.03em] text-foreground sm:text-[34px]">
              Satu biaya admin. Tanpa potongan diam-diam.
            </h2>
            <p className="mt-4 max-w-[42ch] text-pretty text-[15.5px] leading-relaxed text-muted-foreground">
              Biaya dihitung sekali di awal dan ditampilkan utuh sebelum room dibuat. Mau ditanggung pembeli, penjual,
              atau dibagi dua — keputusan tetap di tangan penjual.
            </p>
          </div>

          <div className="overflow-hidden rounded-2xl border border-border bg-card">
            <div className="hidden grid-cols-[1.4fr_1fr_auto] gap-4 border-b border-border bg-surface px-5 py-3 font-mono text-[10px] uppercase tracking-[0.14em] text-subtle-foreground sm:grid">
              <span>Nominal transaksi</span>
              <span>Biaya admin</span>
              <span>Metode</span>
            </div>
            <ul className="divide-y divide-border">
              {TIERS.map((tier) => (
                <li
                  key={tier.range}
                  className="grid grid-cols-1 gap-1 px-5 py-4 sm:grid-cols-[1.4fr_1fr_auto] sm:items-center sm:gap-4"
                >
                  <span className="font-mono text-[13px] font-medium tabular-nums text-foreground">{tier.range}</span>
                  <span className="font-mono text-[13px] font-semibold tabular-nums text-primary-strong">{tier.fee}</span>
                  <span className="font-mono text-[10.5px] uppercase tracking-[0.1em] text-subtle-foreground">
                    {tier.note}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </section>
  );
}
