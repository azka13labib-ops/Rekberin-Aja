"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { LogOut, ShieldCheck, Wallet, LayoutDashboard, Plus } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

export function Navbar() {
  const pathname = usePathname();
  const router = useRouter();
  const [userEmail, setUserEmail] = useState<string | null>(null);

  useEffect(() => {
    const supabase = createClient();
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
    const supabase = createClient();
    await supabase.auth.signOut();
    router.push("/auth");
    router.refresh();
  }

  const navLinkClass = (active: boolean) =>
    `inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors duration-150 ${
      active
        ? "bg-[#18181B] text-[#F4F4F5] border border-[#34343A]"
        : "text-[#A1A1AA] hover:text-[#F4F4F5] hover:bg-[#18181B]/60 border border-transparent"
    }`;

  return (
    <header className="sticky top-0 z-30 border-b border-[#222225] bg-[#0A0A0B]/95 backdrop-blur-sm">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4 sm:px-6">
        <div className="flex items-center gap-6">
          <Link
            href="/"
            className="flex items-center gap-2 text-sm font-semibold tracking-tight text-[#F4F4F5]"
          >
            <span className="flex h-6 w-6 items-center justify-center rounded-md border border-[#34343A] bg-[#18181B] font-mono text-[11px] font-semibold text-[#10B981]">
              RF
            </span>
            <span>RekberFlow</span>
          </Link>

          <nav className="hidden items-center gap-1 sm:flex">
            <Link href="/" className={navLinkClass(pathname === "/")}>
              <Plus className="h-3.5 w-3.5" strokeWidth={1.5} />
              Buat Room
            </Link>
            <Link
              href="/dashboard"
              className={navLinkClass(pathname.startsWith("/dashboard"))}
            >
              <LayoutDashboard className="h-3.5 w-3.5" strokeWidth={1.5} />
              Dashboard
            </Link>
            <Link
              href="/settings/payout"
              className={navLinkClass(pathname.startsWith("/settings/payout"))}
            >
              <Wallet className="h-3.5 w-3.5" strokeWidth={1.5} />
              Rekening
            </Link>
            <Link
              href="/admin"
              className={navLinkClass(pathname.startsWith("/admin"))}
            >
              <ShieldCheck className="h-3.5 w-3.5" strokeWidth={1.5} />
              Admin
            </Link>
          </nav>
        </div>

        <div className="flex items-center gap-2">
          {userEmail ? (
            <>
              <span className="hidden max-w-[160px] truncate font-mono text-xs text-[#71717A] md:inline">
                {userEmail}
              </span>
              <button
                type="button"
                onClick={handleLogout}
                className="inline-flex items-center gap-1.5 rounded-md border border-[#222225] bg-[#111113] px-2.5 py-1.5 text-xs font-medium text-[#A1A1AA] transition-colors duration-150 hover:border-[#34343A] hover:text-[#F4F4F5]"
              >
                <LogOut className="h-3.5 w-3.5" strokeWidth={1.5} />
                Keluar
              </button>
            </>
          ) : (
            <Link
              href="/auth"
              className="inline-flex items-center rounded-md bg-[#F4F4F5] px-3 py-1.5 text-xs font-semibold text-[#0A0A0B] transition-colors duration-150 hover:bg-white"
            >
              Masuk / Daftar
            </Link>
          )}
        </div>
      </div>

      {/* Mobile bottom-strip nav inside header */}
      <div className="flex items-center gap-1 overflow-x-auto border-t border-[#222225] px-4 py-1.5 sm:hidden">
        <Link href="/" className={navLinkClass(pathname === "/")}>
          Buat Room
        </Link>
        <Link
          href="/dashboard"
          className={navLinkClass(pathname.startsWith("/dashboard"))}
        >
          Dashboard
        </Link>
        <Link
          href="/settings/payout"
          className={navLinkClass(pathname.startsWith("/settings/payout"))}
        >
          Rekening
        </Link>
        <Link
          href="/admin"
          className={navLinkClass(pathname.startsWith("/admin"))}
        >
          Admin
        </Link>
      </div>
    </header>
  );
}
