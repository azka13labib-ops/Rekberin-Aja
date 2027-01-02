"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { AlertCircle, ArrowLeft, Check, LockKeyhole, ShieldCheck } from "lucide-react";
import { Brand } from "@/components/brand";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";

const BENEFITS = [
  "Riwayat semua room escrow tersimpan rapi di dasbor",
  "Rekening pencairan tersimpan untuk pembayaran satu klik",
  "Notifikasi status room tanpa perlu kirim bukti transfer",
];

function AuthPanel() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const rawNext = searchParams.get("next");
  const nextPath =
    rawNext && rawNext.startsWith("/") && !rawNext.startsWith("//")
      ? rawNext
      : "/dashboard";

  const [mode, setMode] = useState<"login" | "register" | "forgot" | "reset">(
    searchParams.get("mode") === "reset" ? "reset" : "login"
  );
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(searchParams.get("error"));
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  useEffect(() => {
    try {
      const supabase = createClient();
      const {
        data: { subscription },
      } = supabase.auth.onAuthStateChange((event) => {
        if (event === "PASSWORD_RECOVERY") {
          setMode("reset");
          setErrorMsg(null);
          setInfoMsg("Silakan masukkan kata sandi baru Anda.");
        }
      });
      return () => subscription.unsubscribe();
    } catch {
      return undefined;
    }
  }, []);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);
    setLoading(true);

    try {
      const supabase = createClient();

      if (mode === "forgot") {
        const { error } = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: `${window.location.origin}/auth?mode=reset`,
        });
        if (error) {
          setErrorMsg(error.message);
          return;
        }
        setInfoMsg(
          "Tautan reset kata sandi telah dikirim ke email Anda (jika terdaftar)."
        );
        return;
      }

      if (mode === "reset") {
        const { error } = await supabase.auth.updateUser({ password });
        if (error) {
          setErrorMsg(error.message);
          return;
        }
        setInfoMsg("Kata sandi berhasil diperbarui. Mengarahkan ke dasbor…");
        router.push("/dashboard");
        router.refresh();
        return;
      }

      if (mode === "login") {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) {
          setErrorMsg(error.message);
          return;
        }
        router.push(nextPath);
        router.refresh();
      } else {
        const regRes = await fetch("/api/auth/register", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            email,
            password,
            fullName: fullName.trim() || email.split("@")[0] || "User",
          }),
        });
        const regJson = (await regRes.json()) as {
          ok: boolean;
          error?: { message: string };
        };
        if (!regRes.ok || !regJson.ok) {
          setErrorMsg(regJson.error?.message ?? "Gagal mendaftar akun.");
          return;
        }

        const { error: signInErr } = await supabase.auth.signInWithPassword({
          email,
          password,
        });
        if (signInErr) {
          setErrorMsg(signInErr.message);
          return;
        }
        router.push(nextPath);
        router.refresh();
      }
    } catch {
      setErrorMsg("Terjadi kesalahan saat autentikasi.");
    } finally {
      setLoading(false);
    }
  }

  async function handleGoogleLogin() {
    setErrorMsg(null);
    setInfoMsg(null);
    setGoogleLoading(true);
    try {
      const supabase = createClient();
      const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(nextPath)}`,
        },
      });
      if (error) {
        setErrorMsg(error.message);
        setGoogleLoading(false);
      }
    } catch {
      setErrorMsg("Gagal memulai login Google.");
      setGoogleLoading(false);
    }
  }

  const inputClass =
    "mt-1.5 h-12 w-full rounded-xl border border-border bg-card px-4 text-[15px] text-foreground outline-none transition-colors placeholder:text-subtle-foreground focus:border-primary focus:ring-4 focus:ring-primary/10";

  return (
    <div className="w-full max-w-[400px]">
      <div className="animate-rise">
        <h1 className="text-[28px] font-extrabold leading-tight tracking-[-0.03em] text-foreground">
          {mode === "login"
            ? "Masuk ke Rekberin"
            : mode === "register"
              ? "Buat akun Rekberin"
              : mode === "forgot"
                ? "Reset kata sandi"
                : "Kata sandi baru"}
        </h1>
        <p className="mt-2 text-[14.5px] leading-relaxed text-muted-foreground">
          {mode === "login"
            ? "Masuk untuk menyimpan riwayat transaksi & rekening pencairan."
            : mode === "register"
              ? "Daftar sekali untuk membuat room rekber dan menerima pencairan."
              : mode === "forgot"
                ? "Masukkan email terdaftar untuk menerima tautan pemulihan."
                : "Masukkan kata sandi baru minimal 6 karakter."}
        </p>

        <div
          role="tablist"
          aria-label="Pilih mode autentikasi"
          className="mt-7 grid grid-cols-2 gap-1 rounded-xl border border-border bg-surface p-1"
        >
          {(
            [
              { value: "login", label: "Masuk" },
              { value: "register", label: "Daftar" },
            ] as const
          ).map((item) => {
            const active = mode === item.value;
            return (
              <button
                key={item.value}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  setMode(item.value);
                  setErrorMsg(null);
                  setInfoMsg(null);
                }}
                className={cn(
                  "flex h-9 items-center justify-center rounded-lg text-[12.5px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary",
                  active
                    ? "bg-card text-foreground shadow-[0_1px_2px_rgba(11,19,38,0.08)] ring-1 ring-border"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                {item.label}
              </button>
            );
          })}
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          {mode === "register" && (
            <div>
              <label htmlFor="auth-name" className="text-[13px] font-medium text-foreground">
                Nama lengkap
              </label>
              <input
                id="auth-name"
                type="text"
                required
                autoComplete="name"
                value={fullName}
                onChange={(event) => setFullName(event.target.value)}
                placeholder="Nama Anda"
                className={inputClass}
              />
            </div>
          )}

          {mode !== "reset" && (
            <div>
              <label htmlFor="auth-email" className="text-[13px] font-medium text-foreground">
                Alamat email
              </label>
              <input
                id="auth-email"
                type="email"
                required
                autoComplete="email"
                inputMode="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="nama@email.com"
                className={inputClass}
              />
            </div>
          )}

          {mode !== "forgot" && (
            <div>
              <div className="flex items-center justify-between">
                <label htmlFor="auth-password" className="text-[13px] font-medium text-foreground">
                  {mode === "reset" ? "Kata sandi baru" : "Kata sandi"}
                </label>
                {mode === "login" && (
                  <button
                    type="button"
                    onClick={() => {
                      setMode("forgot");
                      setErrorMsg(null);
                      setInfoMsg(null);
                    }}
                    className="text-[12px] font-medium text-primary-strong underline-offset-4 hover:underline"
                  >
                    Lupa kata sandi?
                  </button>
                )}
              </div>
              <input
                id="auth-password"
                type="password"
                required
                minLength={6}
                autoComplete={mode === "login" ? "current-password" : "new-password"}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="Minimal 6 karakter"
                className={inputClass}
              />
            </div>
          )}

          {infoMsg && (
            <p
              role="status"
              className="rounded-xl border border-success/25 bg-success-soft px-3.5 py-2.5 text-[12.5px] leading-relaxed text-success-strong"
            >
              {infoMsg}
            </p>
          )}
          {errorMsg && (
            <p
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-danger/25 bg-danger-soft px-3.5 py-2.5 text-[12.5px] leading-relaxed text-danger-strong"
            >
              <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden />
              {errorMsg}
            </p>
          )}

          <button
            type="submit"
            disabled={loading || googleLoading}
            className="inline-flex h-12 w-full items-center justify-center rounded-xl bg-primary text-[14.5px] font-semibold text-primary-foreground transition-colors hover:bg-primary-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary active:translate-y-px disabled:pointer-events-none disabled:bg-surface-strong disabled:text-subtle-foreground"
          >
            {loading
              ? "Memproses…"
              : mode === "login"
                ? "Masuk"
                : mode === "register"
                  ? "Daftar & Masuk"
                  : mode === "forgot"
                    ? "Kirim tautan reset"
                    : "Simpan kata sandi baru"}
          </button>
        </form>

        {(mode === "login" || mode === "register") && (
          <>
            <div className="my-5 flex items-center gap-3">
              <span className="h-px flex-1 bg-border" aria-hidden />
              <span className="font-mono text-[10.5px] uppercase tracking-[0.14em] text-subtle-foreground">
                atau
              </span>
              <span className="h-px flex-1 bg-border" aria-hidden />
            </div>

            <button
              type="button"
              disabled={loading || googleLoading}
              onClick={handleGoogleLogin}
              className="inline-flex h-12 w-full items-center justify-center gap-2.5 rounded-xl border border-border-strong bg-card text-[14px] font-semibold text-foreground transition-colors hover:bg-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:pointer-events-none disabled:opacity-60"
            >
              <svg className="size-4 shrink-0" viewBox="0 0 24 24" aria-hidden>
                <path
                  fill="#4285F4"
                  d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                />
                <path
                  fill="#34A853"
                  d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                />
                <path
                  fill="#EA4335"
                  d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                />
              </svg>
              {googleLoading ? "Mengarahkan ke Google…" : "Lanjutkan dengan Google"}
            </button>
          </>
        )}

        <p className="mt-4 text-center text-[12px] leading-relaxed text-muted-foreground">
          {mode === "login" ? "Belum punya akun? " : "Sudah ingat akun? "}
          <button
            type="button"
            onClick={() => {
              setMode(mode === "login" ? "register" : "login");
              setErrorMsg(null);
              setInfoMsg(null);
            }}
            className="font-semibold text-primary-strong underline-offset-4 hover:underline"
          >
            {mode === "login" ? "Daftar sekarang" : "Masuk di sini"}
          </button>
        </p>
      </div>

      <div className="mt-8 flex items-start gap-2.5 rounded-xl border border-border bg-surface p-3.5">
        <ShieldCheck className="mt-0.5 size-4 shrink-0 text-success" aria-hidden />
        <p className="text-[12px] leading-relaxed text-muted-foreground">
          Dilindungi enkripsi 256-bit. Rekberin tidak akan pernah meminta password atau kode OTP Anda lewat chat.
        </p>
      </div>

      <p className="mt-4 flex items-center justify-center gap-1.5 text-[11.5px] text-subtle-foreground">
        <LockKeyhole className="size-3" aria-hidden />
        Dengan masuk, kamu menyetujui Syarat Layanan &amp; Kebijakan Privasi.
      </p>
    </div>
  );
}

export default function AuthPage() {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)]">
      <aside className="hidden flex-col justify-between border-r border-border bg-surface p-10 lg:flex">
        <Brand />
        <div className="max-w-sm">
          <p className="font-mono text-[10.5px] font-medium uppercase tracking-[0.18em] text-muted-foreground">
            Akun Rekberin
          </p>
          <h2 className="mt-4 text-balance text-[30px] font-extrabold leading-[1.1] tracking-[-0.03em] text-foreground">
            Satu akun untuk semua transaksi amanmu.
          </h2>
          <ul className="mt-7 space-y-3">
            {BENEFITS.map((benefit) => (
              <li key={benefit} className="flex items-start gap-2.5 text-[13.5px] leading-relaxed text-muted-foreground">
                <span className="mt-0.5 grid size-[18px] shrink-0 place-items-center rounded-full bg-primary-soft text-primary-strong">
                  <Check className="size-3" strokeWidth={3} aria-hidden />
                </span>
                {benefit}
              </li>
            ))}
          </ul>
        </div>
        <p className="font-mono text-[10.5px] uppercase tracking-[0.14em] text-subtle-foreground">
          Rekber otomatis · 24/7
        </p>
      </aside>

      <main className="flex flex-col">
        <header className="flex h-16 items-center justify-between px-5 sm:px-8 lg:justify-end">
          <Brand className="lg:hidden" />
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 rounded-md text-[12.5px] font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            <ArrowLeft className="size-3.5" aria-hidden />
            Kembali ke beranda
          </Link>
        </header>
        <div className="flex flex-1 items-start justify-center px-5 pb-14 pt-6 sm:px-8 lg:items-center lg:pt-0">
          <Suspense fallback={<div className="h-96 w-full max-w-[400px] animate-pulse rounded-2xl bg-surface" />}>
            <AuthPanel />
          </Suspense>
        </div>
      </main>
    </div>
  );
}
