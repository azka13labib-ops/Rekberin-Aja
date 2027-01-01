"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { LogOut } from "lucide-react";
import { Brand } from "@/components/brand";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";

const LINKS = [
  { href: "/", label: "Buat Room", exact: true },
  { href: "/dashboard", label: "Dasbor", exact: false },
  { href: "/settings/payout", label: "Rekening", exact: false },
  { href: "/admin", label: "Admin", exact: false },
];

export function AppHeader() {
  const pathname = usePathname();
  const router = useRouter();
  const [userEmail, setUserEmail] = useState<string | null>(null);

  useEffect(() => {
    let supabase: ReturnType<typeof createClient>;
    try {
      supabase = createClient();
    } catch {
      setUserEmail(null);
      return;
    }
    supabase.auth.getUser().then(({ data }) => {
      setUserEmail(data.user?.email ?? null);
    });
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setUserEmail(session?.user?.email ?? null);
    });
    return () => subscription.unsubscribe();
  }, []);

  async function handleLogout() {
    try {
      const supabase = createClient();
      await supabase.auth.signOut();
    } catch {
      // Tetap arahkan ke halaman masuk walau konfigurasi auth belum tersedia.
    }
    router.push("/auth");
    router.refresh();
  }

  function linkClass(active: boolean) {
    return cn(
      "shrink-0 rounded-lg px-2.5 py-1.5 text-[13px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary",
      active ? "bg-primary-soft text-primary-strong" : "text-muted-foreground hover:bg-surface hover:text-foreground"
    );
  }

  return (
    <header className="sticky top-0 z-40 border-b border-border bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/85">
      <div className="mx-auto flex h-14 w-full max-w-6xl items-center gap-3 px-4 sm:px-6">
        <Brand />
        <span className="hidden h-5 w-px bg-border sm:block" aria-hidden />
        <nav aria-label="Navigasi utama" className="hidden items-center gap-1 sm:flex">
          {LINKS.map((link) => {
            const active = link.exact
              ? pathname === link.href
              : pathname.startsWith(link.href);
            return (
              <Link key={link.href} href={link.href} className={linkClass(active)} aria-current={active ? "page" : undefined}>
                {link.label}
              </Link>
            );
          })}
        </nav>

        <div className="ml-auto flex items-center gap-2">
          {userEmail ? (
            <>
              <span className="hidden max-w-[180px] truncate font-mono text-[11.5px] text-subtle-foreground md:inline">
                {userEmail}
              </span>
              <button
                type="button"
                onClick={handleLogout}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border-strong bg-card px-3 text-[12.5px] font-semibold text-foreground transition-colors hover:bg-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                <LogOut className="size-3.5" aria-hidden />
                Keluar
              </button>
            </>
          ) : (
            <Link
              href="/auth"
              className="inline-flex h-9 items-center rounded-lg border border-border-strong bg-card px-3.5 text-[13px] font-semibold text-foreground transition-colors hover:bg-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              Masuk
            </Link>
          )}
        </div>
      </div>

      <div className="flex items-center gap-1 overflow-x-auto border-t border-border px-4 py-1.5 no-scrollbar sm:hidden">
        {LINKS.map((link) => {
          const active = link.exact ? pathname === link.href : pathname.startsWith(link.href);
          return (
            <Link key={link.href} href={link.href} className={linkClass(active)} aria-current={active ? "page" : undefined}>
              {link.label}
            </Link>
          );
        })}
      </div>
    </header>
  );
}
