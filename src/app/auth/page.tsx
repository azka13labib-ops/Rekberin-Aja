"use client";

import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { AlertCircle, Lock } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

function AuthForm() {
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

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);
    setLoading(true);

    try {
      const supabase = createClient();

      if (mode === "login") {
        const { error } = await supabase.auth.signInWithPassword({
          email,
          password,
        });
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
          options: {
            data: { full_name: fullName || email.split("@")[0] },
          },
        });
        if (error) {
          setErrorMsg(error.message);
          return;
        }
        if (data.session) {
          router.push(nextPath);
          router.refresh();
        } else {
          setInfoMsg(
            "Registrasi berhasil! Cek email Anda untuk verifikasi atau silakan login."
          );
          setMode("login");
        }
      }
    } catch {
      setErrorMsg("Terjadi kesalahan saat autentikasi.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto max-w-md rounded-lg border border-[#222225] bg-[#111113] p-6">
      <div className="mb-5 flex items-center justify-between border-b border-[#222225] pb-4">
        <div>
          <h1 className="text-base font-semibold tracking-tight text-[#F4F4F5]">
            {mode === "login" ? "Masuk ke RekberFlow" : "Daftar Akun Baru"}
          </h1>
          <p className="text-xs text-[#71717A]">
            Autentikasi terenkripsi via Supabase Auth
          </p>
        </div>
        <Lock className="h-4 w-4 text-[#10B981]" strokeWidth={1.5} />
      </div>

      <div className="mb-4 grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => setMode("login")}
          className={`rounded-md border px-3 py-1.5 text-xs font-medium transition-colors ${
            mode === "login"
              ? "border-[#F4F4F5] bg-[#F4F4F5] text-[#0A0A0B]"
              : "border-[#222225] bg-[#18181B] text-[#A1A1AA]"
          }`}
        >
          Masuk
        </button>
        <button
          type="button"
          onClick={() => setMode("register")}
          className={`rounded-md border px-3 py-1.5 text-xs font-medium transition-colors ${
            mode === "register"
              ? "border-[#F4F4F5] bg-[#F4F4F5] text-[#0A0A0B]"
              : "border-[#222225] bg-[#18181B] text-[#A1A1AA]"
          }`}
        >
          Daftar
        </button>
      </div>

      <form onSubmit={handleSubmit} className="space-y-3.5">
        {mode === "register" && (
          <div>
            <label className="mb-1.5 block text-[11px] font-medium uppercase tracking-[0.08em] text-[#71717A]">
              Nama Lengkap
            </label>
            <input
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Nama Anda"
              className="w-full rounded-md border border-[#222225] bg-[#18181B] px-3 py-2 text-sm text-[#F4F4F5] placeholder-[#71717A] focus:border-[#34343A] focus:outline-none"
            />
          </div>
        )}

        <div>
          <label className="mb-1.5 block text-[11px] font-medium uppercase tracking-[0.08em] text-[#71717A]">
            Email
          </label>
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="nama@email.com"
            className="w-full rounded-md border border-[#222225] bg-[#18181B] px-3 py-2 text-sm text-[#F4F4F5] placeholder-[#71717A] focus:border-[#34343A] focus:outline-none"
          />
        </div>

        <div>
          <label className="mb-1.5 block text-[11px] font-medium uppercase tracking-[0.08em] text-[#71717A]">
            Kata Sandi
          </label>
          <input
            type="password"
            required
            minLength={6}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Minimal 6 karakter"
            className="w-full rounded-md border border-[#222225] bg-[#18181B] px-3 py-2 text-sm text-[#F4F4F5] placeholder-[#71717A] focus:border-[#34343A] focus:outline-none"
          />
        </div>

        {errorMsg && (
          <div className="flex items-start gap-2 rounded-md border border-[#EF4444]/30 bg-[#18181B] px-3 py-2 text-xs text-[#EF4444]">
            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" strokeWidth={1.5} />
            <span>{errorMsg}</span>
          </div>
        )}

        {infoMsg && (
          <div className="rounded-md border border-[#10B981]/30 bg-[#18181B] px-3 py-2 text-xs text-[#10B981]">
            {infoMsg}
          </div>
        )}

        <button
          type="submit"
          disabled={loading}
          className="w-full rounded-md bg-[#F4F4F5] px-4 py-2 text-xs font-semibold text-[#0A0A0B] transition-colors hover:bg-white disabled:opacity-50"
        >
          {loading
            ? "Memproses..."
            : mode === "login"
              ? "Masuk"
              : "Buat Akun"}
        </button>
      </form>
    </div>
  );
}

export default function AuthPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto h-80 max-w-md animate-pulse rounded-lg border border-[#222225] bg-[#111113]" />
      }
    >
      <AuthForm />
    </Suspense>
  );
}
