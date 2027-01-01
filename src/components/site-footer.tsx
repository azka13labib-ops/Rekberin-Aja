import Link from "next/link";
import { Brand } from "@/components/brand";

export function SiteFooter() {
  return (
    <footer className="border-t border-border bg-background">
      <div className="mx-auto w-full max-w-6xl px-5 py-12 sm:px-8">
        <div className="flex flex-col gap-10 md:flex-row md:items-start md:justify-between">
          <div className="max-w-xs">
            <Brand />
            <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
              Rekber otomatis 24/7 untuk transaksi akun game, item digital, dan jasa di ekosistem digital Indonesia.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-x-12 gap-y-2 text-sm sm:grid-cols-3">
            <div className="flex flex-col gap-2.5">
              <p className="font-mono text-[10px] font-medium uppercase tracking-[0.16em] text-subtle-foreground">
                Produk
              </p>
              <a href="#builder" className="text-muted-foreground transition-colors hover:text-foreground">
                Buat Link
              </a>
              <a href="#tarif" className="text-muted-foreground transition-colors hover:text-foreground">
                Tarif
              </a>
              <Link href="/dashboard" className="text-muted-foreground transition-colors hover:text-foreground">
                Dasbor
              </Link>
            </div>
            <div className="flex flex-col gap-2.5">
              <p className="font-mono text-[10px] font-medium uppercase tracking-[0.16em] text-subtle-foreground">
                Akun
              </p>
              <Link href="/auth" className="text-muted-foreground transition-colors hover:text-foreground">
                Masuk
              </Link>
              <Link href="/settings/payout" className="text-muted-foreground transition-colors hover:text-foreground">
                Rekening Pencairan
              </Link>
              <Link href="/admin" className="text-muted-foreground transition-colors hover:text-foreground">
                Konsol Admin
              </Link>
            </div>
            <div className="flex flex-col gap-2.5">
              <p className="font-mono text-[10px] font-medium uppercase tracking-[0.16em] text-subtle-foreground">
                Keamanan
              </p>
              <a href="#keamanan" className="text-muted-foreground transition-colors hover:text-foreground">
                Log Permanen
              </a>
              <a href="#keamanan" className="text-muted-foreground transition-colors hover:text-foreground">
                Anti-Hackback
              </a>
              <a href="#faq" className="text-muted-foreground transition-colors hover:text-foreground">
                FAQ
              </a>
            </div>
          </div>
        </div>
        <div className="mt-12 flex flex-col gap-3 border-t border-border pt-6 text-[12.5px] text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
          <p>© 2027 Rekberin. Mode sandbox — tidak ada transaksi nyata.</p>
          <p className="font-mono text-[10.5px] uppercase tracking-[0.14em] text-subtle-foreground">
            QRIS · Virtual Account · 24/7
          </p>
        </div>
      </div>
    </footer>
  );
}
