"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { LogOut } from "lucide-react";
import { Brand, SandboxBadge } from "@/components/brand";
import { NotificationBell } from "@/components/notification-bell";
import { createClient } from "@/lib/supabase/client";

export function SiteHeader() {
  const router = useRouter();
  const [user, setUser] = useState<{ id: string; email: string; role: string } | null>(null);

  useEffect(() => {
    fetch("/api/me")
      .then((res) => res.json())
      .then((json: { ok: boolean; data?: { authenticated: boolean; user?: { id: string; email: string; role: string } | null } }) => {
        if (json.ok && json.data?.authenticated && json.data.user) {
          setUser(json.data.user);
        }
      })
      .catch(() => undefined);
  }, []);

  async function handleLogout() {
    try {
      const supabase = createClient();
      await supabase.auth.signOut();
    } catch {
      // ignore
    }
    setUser(null);
    router.refresh();
  }

  return (
    <header className="sticky top-0 z-40 border-b border-border bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/85">
      <div className="mx-auto flex h-14 w-full max-w-6xl items-center gap-2 px-4 sm:h-16 sm:gap-3 sm:px-8">
        <Brand />
        <div className="ml-auto flex items-center gap-2 sm:gap-3">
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
              Dasbor
            </Link>
            {user?.role === "ADMIN" && (
              <Link href="/admin" className="transition-colors hover:text-foreground">
                Admin
              </Link>
            )}
          </nav>
          <SandboxBadge className="hidden sm:inline-flex" />
          {user ? (
            <div className="flex items-center gap-1.5 sm:gap-2">
              <NotificationBell userId={user.id} />
              <Link
                href="/dashboard"
                className="inline-flex h-9 items-center rounded-lg bg-primary px-3 text-[13px] font-semibold text-primary-foreground transition-colors hover:bg-primary-strong sm:px-3.5 sm:text-sm md:hidden"
              >
                Dasbor
              </Link>
              <button
                type="button"
                onClick={handleLogout}
                aria-label="Keluar"
                className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-border-strong bg-card px-2.5 text-sm font-semibold text-foreground transition-colors hover:bg-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary sm:px-3"
              >
                <LogOut className="size-3.5" aria-hidden />
                <span className="hidden sm:inline">Keluar</span>
              </button>
            </div>
          ) : (
            <Link
              href="/auth"
              className="inline-flex h-9 items-center rounded-lg border border-border-strong bg-card px-3.5 text-sm font-semibold text-foreground transition-colors hover:bg-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              Masuk
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}
