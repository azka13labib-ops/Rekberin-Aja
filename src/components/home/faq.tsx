const FAQS = [
  {
    q: "Apa itu rekber otomatis?",
    a: "Rekberin menahan uang pembeli di rekening escrow sampai barang atau akun diterima sesuai kesepakatan. Tidak ada admin manual yang menahan dana — status berubah otomatis dari pembayaran terverifikasi sampai serah terima.",
  },
  {
    q: "Kapan dana cair ke penjual?",
    a: "Pada mode instan, dana cair begitu pembeli mencentang checklist serah terima dan menekan Done. Pada mode hold garansi, dana cair otomatis setelah 6, 12, atau 24 jam tanpa komplain.",
  },
  {
    q: "Bagaimana jika pembeli menemukan masalah?",
    a: "Pembeli atau penjual bisa mengajukan komplain selama status masih Dana Ditahan atau Dikirim. Timer auto-release dibekukan, lalu admin memutuskan setelah memeriksa log percakapan dan bukti.",
  },
  {
    q: "Metode pembayaran apa yang didukung?",
    a: "QRIS untuk semua nominal, dan Virtual Account untuk transaksi di atas Rp 100.000. Verifikasi pembayaran berjalan otomatis lewat webhook payment gateway.",
  },
  {
    q: "Apakah platform ini sudah memproses uang asli?",
    a: "Belum. Mode saat ini adalah sandbox: pembayaran dan pencairan disimulasikan untuk menguji alur, dan seluruh transaksi ditandai jelas sebagai simulasi.",
  },
];

export function Faq() {
  return (
    <section id="faq" className="scroll-mt-24 border-t border-border">
      <div className="mx-auto w-full max-w-6xl px-5 py-16 sm:px-8 lg:py-20">
        <div className="grid gap-8 lg:grid-cols-[minmax(0,0.7fr)_minmax(0,1.3fr)] lg:gap-14">
          <div>
            <p className="font-mono text-[10.5px] font-medium uppercase tracking-[0.18em] text-muted-foreground">FAQ</p>
            <h2 className="mt-4 text-balance text-[28px] font-extrabold leading-[1.1] tracking-[-0.03em] text-foreground sm:text-[34px]">
              Pertanyaan yang sering ditanya.
            </h2>
          </div>

          <div className="divide-y divide-border border-y border-border">
            {FAQS.map((item) => (
              <details key={item.q} className="group py-4">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-[15px] font-semibold text-foreground outline-none focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary [&::-webkit-details-marker]:hidden">
                  {item.q}
                  <span
                    aria-hidden
                    className="grid size-6 shrink-0 place-items-center rounded-full border border-border text-[13px] font-medium text-muted-foreground transition-transform group-open:rotate-45"
                  >
                    +
                  </span>
                </summary>
                <p className="mt-3 max-w-[62ch] text-[13.5px] leading-relaxed text-muted-foreground">{item.a}</p>
              </details>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
