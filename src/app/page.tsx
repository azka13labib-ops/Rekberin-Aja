import type { Metadata } from "next";
import { Check } from "lucide-react";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { RoomBuilder } from "@/components/home/room-builder";
import { FeeSection } from "@/components/home/fee-section";
import { SecuritySection } from "@/components/home/security-section";
import { Faq } from "@/components/home/faq";

export const metadata: Metadata = {
  title: "Rekberin — Rekber Otomatis 24/7",
  description:
    "Transaksi akun aman, dana cair otomatis. Rekber otomatis 24/7 dengan verifikasi QRIS & Virtual Account di bawah 5 detik, log permanen, dan checklist anti-hackback.",
};

const STEPS = [
  {
    title: "Buat link",
    body: "Isi nominal & nama barang, lalu bagikan link /tx/ ke pembeli.",
  },
  {
    title: "Dana ditahan",
    body: "Pembeli bayar via QRIS atau VA. Dana aman di escrow, penjual mulai bekerja.",
  },
  {
    title: "Done & cair",
    body: "Pembeli cek checklist serah terima, tahan tombol Done, dana cair otomatis.",
  },
];

const TRUST_POINTS = ["Verifikasi < 5 detik", "Auto-release 24 jam", "Log permanen"];

export default function HomePage() {
  return (
    <>
      <SiteHeader />
      <main>
        <section className="mx-auto w-full max-w-6xl px-5 pb-14 pt-10 sm:px-8 sm:pt-14 lg:pb-20 lg:pt-20">
          <div className="grid items-start gap-10 lg:grid-cols-[minmax(0,1.06fr)_minmax(0,0.94fr)] lg:grid-rows-[auto_1fr] lg:gap-x-12 lg:gap-y-12 xl:gap-x-14">
            <div className="animate-rise">
              <p className="flex items-center gap-2 font-mono text-[10.5px] font-medium uppercase tracking-[0.18em] text-muted-foreground">
                <span className="relative flex size-1.5" aria-hidden>
                  <span className="absolute inline-flex size-full animate-soft-ping rounded-full bg-success" />
                  <span className="relative inline-flex size-1.5 rounded-full bg-success" />
                </span>
                Rekber otomatis · aktif 24/7
              </p>
              <h1 className="mt-5 text-balance text-[36px] font-extrabold leading-[1.05] tracking-[-0.04em] text-foreground sm:text-[50px] lg:text-[44px] xl:text-[50px]">
                <span className="block">Transaksi akun aman.</span>
                <span className="block text-primary">Dana cair otomatis.</span>
              </h1>
              <p className="mt-5 max-w-[46ch] text-pretty text-[16.5px] leading-relaxed text-muted-foreground sm:text-[17.5px]">
                Rekberin menahan dana pembeli sampai serah terima selesai. Verifikasi QRIS &amp; Virtual Account di bawah 5
                detik — tanpa antre admin, tanpa kirim bukti transfer.
              </p>
              <ul className="mt-7 flex flex-wrap items-center gap-x-5 gap-y-2">
                {TRUST_POINTS.map((point) => (
                  <li key={point} className="flex items-center gap-1.5 text-[12.5px] font-medium text-muted-foreground">
                    <Check className="size-3.5 text-success" strokeWidth={2.6} aria-hidden />
                    {point}
                  </li>
                ))}
              </ul>
            </div>

            <div className="animate-rise [animation-delay:90ms] lg:col-start-2 lg:row-span-2 lg:row-start-1">
              <RoomBuilder />
            </div>

            <div id="cara-kerja" className="scroll-mt-24 lg:col-start-1 lg:row-start-2">
              <p className="font-mono text-[10.5px] font-medium uppercase tracking-[0.18em] text-muted-foreground">
                Cara kerja
              </p>
              <ol className="mt-4 border-t border-border">
                {STEPS.map((step, index) => (
                  <li key={step.title} className="grid grid-cols-[36px_1fr] gap-3 border-b border-border py-4">
                    <span className="font-mono text-[12px] font-medium tabular-nums text-primary">0{index + 1}</span>
                    <div>
                      <h3 className="text-[14.5px] font-semibold tracking-[-0.01em] text-foreground">{step.title}</h3>
                      <p className="mt-1 max-w-[46ch] text-[13.5px] leading-relaxed text-muted-foreground">{step.body}</p>
                    </div>
                  </li>
                ))}
              </ol>
            </div>
          </div>
        </section>

        <FeeSection />
        <SecuritySection />
        <Faq />
      </main>
      <SiteFooter />
    </>
  );
}
