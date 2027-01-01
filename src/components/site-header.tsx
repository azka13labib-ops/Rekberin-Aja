import Link from "next/link";
import { Brand, SandboxBadge } from "@/components/brand";

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-border bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/85">
      <div className="mx-auto flex h-16 w-full max-w-6xl items-center gap-3 px-5 sm:px-8">
        <Brand />
        <div className="ml-auto flex items-center gap-2.5 sm:gap-3">
          <nav
            aria-label="Navigasi utama"
            className="hidden items-center gap-7 text-sm font-medium text-muted-foreground md:flex"
          >
            <a href="#cara-kerja" className="transition-colors hover:text-foreground">
              Cara Kerja
            </a>
            <a href="#tarif" className="transition-colors hover:text-foreground">
              Tarif
            </a>
            <Link href="/dashboard" className="transition-colors hover:text-foreground">
              Riwayat
            </Link>
          </nav>
          <SandboxBadge />
          <Link
            href="/auth"
            className="inline-flex h-9 items-center rounded-lg border border-border-strong bg-card px-3.5 text-sm font-semibold text-foreground transition-colors hover:bg-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            Masuk
          </Link>
        </div>
      </div>
    </header>
  );
}
