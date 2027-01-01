import { FileLock2, ListChecks, TimerReset } from "lucide-react";

const PILLARS = [
  {
    icon: FileLock2,
    title: "Log permanen",
    body: "Setiap pesan, lampiran bukti, dan perubahan status tercatat berurutan dan tidak dapat diubah atau dihapus.",
  },
  {
    icon: ListChecks,
    title: "Checklist anti-hackback",
    body: "Pembeli wajib mencentang tiga butir serah terima — cek spesifikasi, ganti email & password, matikan 2FA lama — sebelum dana cair.",
  },
  {
    icon: TimerReset,
    title: "Auto-release & hold garansi",
    body: "Lupa menekan Done? Dana cair otomatis sesuai tenggat. Penjual juga bisa mengaktifkan masa garansi 6–24 jam.",
  },
];

export function SecuritySection() {
  return (
    <section id="keamanan" className="scroll-mt-24 border-t border-border bg-surface">
      <div className="mx-auto w-full max-w-6xl px-5 py-16 sm:px-8 lg:py-20">
        <p className="font-mono text-[10.5px] font-medium uppercase tracking-[0.18em] text-muted-foreground">Keamanan</p>
        <h2 className="mt-4 max-w-[22ch] text-balance text-[28px] font-extrabold leading-[1.1] tracking-[-0.03em] text-foreground sm:text-[34px]">
          Tiga lapis perlindungan untuk kedua belah pihak.
        </h2>

        <div className="mt-10 grid gap-4 md:grid-cols-3">
          {PILLARS.map((pillar) => (
            <article key={pillar.title} className="rounded-2xl border border-border bg-card p-6">
              <span className="grid size-10 place-items-center rounded-xl bg-primary-soft text-primary-strong">
                <pillar.icon className="size-[18px]" aria-hidden />
              </span>
              <h3 className="mt-5 text-[15.5px] font-semibold tracking-[-0.01em] text-foreground">{pillar.title}</h3>
              <p className="mt-2 text-[13.5px] leading-relaxed text-muted-foreground">{pillar.body}</p>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
