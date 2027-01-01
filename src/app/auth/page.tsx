"use client";

import { Suspense, useState } from "react";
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
  const nextPath = searchParams.get("next") || "/dashboard";

  const [mode, setMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);
    setLoading(true);

    try {
      const supabase = createClient();

      if (mode === "login") {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) {
          setErrorMsg(error.message);
          return;
        }
        router.push(nextPath);
        router.refresh();
      } else {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: { data: { full_name: fullName || email.split("@")[0] } },
        });
        if (error) {
          setErrorMsg(error.message);
          return;
        }
        if (data.session) {
          router.push(nextPath);
          router.refresh();
        } else {
          setInfoMsg("Registrasi berhasil! Cek email Anda untuk verifikasi atau silakan masuk.");
          setMode("login");
        }
      }
    } catch {
      setErrorMsg("Terjadi kesalahan saat autentikasi.");
    } finally {
      setLoading(false);
    }
  }

  const inputClass =
    "mt-1.5 h-12 w-full rounded-xl border border-border bg-card px-4 text-[15px] text-foreground outline-none transition-colors placeholder:text-subtle-foreground focus:border-primary focus:ring-4 focus:ring-primary/10";

  return (
    <div className="w-full max-w-[400px]">
      <div className="animate-rise">
        <h1 className="text-[28px] font-extrabold leading-tight tracking-[-0.03em] text-foreground">
          {mode === "login" ? "Masuk ke Rekberin" : "Buat akun Rekberin"}
        </h1>
        <p className="mt-2 text-[14.5px] leading-relaxed text-muted-foreground">
          {mode === "login"
            ? "Masuk untuk menyimpan riwayat transaksi & rekening pencairan."
            : "Daftar sekali untuk membuat room rekber dan menerima pencairan."}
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

          <div>
            <label htmlFor="auth-password" className="text-[13px] font-medium text-foreground">
              Kata sandi
            </label>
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
            disabled={loading}
            className="inline-flex h-12 w-full items-center justify-center rounded-xl bg-primary text-[14.5px] font-semibold text-primary-foreground transition-colors hover:bg-primary-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary active:translate-y-px disabled:pointer-events-none disabled:bg-surface-strong disabled:text-subtle-foreground"
          >
            {loading ? "Memproses…" : mode === "login" ? "Masuk" : "Daftar & Masuk"}
          </button>
        </form>

        <p className="mt-4 text-center text-[12px] leading-relaxed text-muted-foreground">
          {mode === "login" ? "Belum punya akun? " : "Sudah punya akun? "}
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
