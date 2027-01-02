"use client";

import { useCallback, useEffect, useState } from "react";
import { AlertCircle, CheckCircle2, Landmark, Plus, Star, Trash2 } from "lucide-react";
import { AppHeader } from "@/components/app-header";
import { StatusPill } from "@/components/status-badge";
import { createClient } from "@/lib/supabase/client";
import type { PayoutAccount } from "@/types/escrow";

const BANK_OPTIONS = [
  "BCA",
  "BRI",
  "BNI",
  "MANDIRI",
  "BSI",
  "CIMB",
  "DANA",
  "OVO",
  "GOPAY",
  "SHOPEEPAY",
];

export default function PayoutSettingsPage() {
  const [accounts, setAccounts] = useState<PayoutAccount[]>([]);
  const [loading, setLoading] = useState(true);
  const [unauthorized, setUnauthorized] = useState(false);
  const [bankCode, setBankCode] = useState("BCA");
  const [accountNumber, setAccountNumber] = useState("");
  const [accountHolder, setAccountHolder] = useState("");
  const [isDefault, setIsDefault] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [verifiedName, setVerifiedName] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [busyDeleteId, setBusyDeleteId] = useState<string | null>(null);
  const [busyDefaultId, setBusyDefaultId] = useState<string | null>(null);

  const loadAccounts = useCallback(async () => {
    setLoading(true);
    const res = await fetch("/api/payout-accounts");
    if (res.status === 401) {
      setUnauthorized(true);
      setLoading(false);
      return;
    }
    if (res.ok) {
      const json = (await res.json()) as { ok: boolean; data?: { accounts: PayoutAccount[] } };
      setAccounts(json.data?.accounts ?? []);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    let supabase: ReturnType<typeof createClient>;
    try {
      supabase = createClient();
    } catch {
      setUnauthorized(true);
      setLoading(false);
      return;
    }
    supabase.auth.getUser().then(({ data }) => {
      if (!data.user) {
        setUnauthorized(true);
        setLoading(false);
        return;
      }
      void loadAccounts();
    });
  }, [loadAccounts]);

  async function handleAdd(event: React.FormEvent) {
    event.preventDefault();
    setErrorMsg(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/payout-accounts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ bankCode, accountNumber, accountHolder, isDefault }),
      });
      const json = (await res.json()) as { ok: boolean; error?: { message: string } };
      if (!res.ok || !json.ok) {
        setErrorMsg(json.error?.message ?? "Gagal menambah rekening");
        return;
      }
      setAccountNumber("");
      setAccountHolder("");
      setVerifiedName(null);
      await loadAccounts();
    } finally {
      setSubmitting(false);
    }
  }

  async function handleVerifyInquiry() {
    setErrorMsg(null);
    setVerifiedName(null);
    if (accountNumber.length < 5) {
      setErrorMsg("Masukkan nomor rekening/e-wallet terlebih dahulu.");
      return;
    }
    setVerifying(true);
    try {
      const res = await fetch("/api/payout-accounts/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ bankCode, accountNumber }),
      });
      const json = (await res.json()) as {
        ok: boolean;
        data?: { accountName?: string };
        error?: { message: string };
      };
      if (!res.ok || !json.ok) {
        setErrorMsg(json.error?.message ?? "Rekening tidak valid");
        return;
      }
      if (json.data?.accountName) {
        setVerifiedName(json.data.accountName);
        if (!accountHolder.trim()) {
          setAccountHolder(json.data.accountName);
        }
      }
    } finally {
      setVerifying(false);
    }
  }

  async function handleSetDefault(id: string) {
    setErrorMsg(null);
    setBusyDefaultId(id);
    try {
      const res = await fetch("/api/payout-accounts", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id }),
      });
      const json = (await res.json()) as { ok: boolean; error?: { message: string } };
      if (!res.ok || !json.ok) {
        setErrorMsg(json.error?.message ?? "Gagal mengubah rekening utama");
        return;
      }
      await loadAccounts();
    } finally {
      setBusyDefaultId(null);
    }
  }

  async function handleDelete(id: string) {
    setErrorMsg(null);
    setBusyDeleteId(id);
    try {
      const res = await fetch(`/api/payout-accounts?id=${id}`, { method: "DELETE" });
      const json = (await res.json()) as { ok: boolean; error?: { message: string } };
      if (!res.ok || !json.ok) {
        setErrorMsg(json.error?.message ?? "Gagal menghapus rekening");
        return;
      }
      await loadAccounts();
    } finally {
      setBusyDeleteId(null);
    }
  }

  const inputClass =
    "mt-2 h-12 w-full rounded-xl border border-border bg-card px-4 text-[15px] text-foreground outline-none transition-colors placeholder:text-subtle-foreground focus:border-primary focus:ring-4 focus:ring-primary/10";

  return (
    <>
      <AppHeader />
      <main className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 lg:py-10">
        <div>
          <p className="font-mono text-[10.5px] font-medium uppercase tracking-[0.18em] text-muted-foreground">
            Pengaturan
          </p>
          <h1 className="mt-2 text-[28px] font-extrabold leading-tight tracking-[-0.03em] text-foreground">
            Rekening pencairan
          </h1>
          <p className="mt-1.5 max-w-[60ch] text-[14px] leading-relaxed text-muted-foreground">
            Dana escrow diteruskan ke rekening yang dipilih saat room dibuat. Nominal yang diawali{" "}
            <code className="rounded bg-surface px-1.5 py-0.5 font-mono text-[12px] text-foreground">0000</code>{" "}
            akan menyimulasikan payout gagal di sandbox.
          </p>
        </div>

        {unauthorized ? (
          <div className="mt-8 rounded-2xl border border-border bg-card px-6 py-14 text-center">
            <p className="text-[14px] font-semibold text-foreground">Masuk dulu untuk mengelola rekening</p>
            <p className="mx-auto mt-1.5 max-w-sm text-[13px] leading-relaxed text-muted-foreground">
              Rekening pencairan terikat ke akun Rekberin kamu.
            </p>
            <a
              href="/auth?next=/settings/payout"
              className="mt-4 inline-flex h-10 items-center rounded-xl bg-primary px-4 text-[13.5px] font-semibold text-primary-foreground transition-colors hover:bg-primary-strong"
            >
              Masuk
            </a>
          </div>
        ) : (
          <div className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
            <section className="rounded-2xl border border-border bg-card p-5 sm:p-6 lg:col-span-5">
              <div className="flex items-center gap-2.5">
                <span className="grid size-9 place-items-center rounded-xl bg-primary-soft text-primary-strong">
                  <Landmark className="size-[18px]" aria-hidden />
                </span>
                <h2 className="text-[15.5px] font-semibold tracking-[-0.01em] text-foreground">
                  Tambah rekening baru
                </h2>
              </div>

              <form onSubmit={handleAdd} className="mt-5 space-y-4">
                <div>
                  <label htmlFor="bank" className="text-[13px] font-medium text-foreground">
                    Bank / e-wallet
                  </label>
                  <select
                    id="bank"
                    value={bankCode}
                    onChange={(event) => setBankCode(event.target.value)}
                    className="mt-2 h-12 w-full rounded-xl border border-border bg-card px-3 font-mono text-[13.5px] text-foreground outline-none transition-colors focus:border-primary focus:ring-4 focus:ring-primary/10"
                  >
                    {BANK_OPTIONS.map((bank) => (
                      <option key={bank} value={bank}>
                        {bank}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="account-number" className="text-[13px] font-medium text-foreground">
                    Nomor rekening / HP
                  </label>
                  <div className="mt-2 flex gap-2">
                    <input
                      id="account-number"
                      type="text"
                      required
                      inputMode="numeric"
                      pattern="[0-9]{5,25}"
                      value={accountNumber}
                      onChange={(event) => {
                        setAccountNumber(event.target.value.replace(/[^0-9]/g, ""));
                        setVerifiedName(null);
                      }}
                      placeholder="1234567890"
                      className="h-12 min-w-0 flex-1 rounded-xl border border-border bg-card px-4 font-mono text-[15px] tabular-nums text-foreground outline-none transition-colors placeholder:text-subtle-foreground focus:border-primary focus:ring-4 focus:ring-primary/10"
                    />
                    <button
                      type="button"
                      disabled={verifying || accountNumber.length < 5}
                      onClick={handleVerifyInquiry}
                      className="h-12 shrink-0 rounded-xl border border-border-strong bg-surface px-3.5 text-[12.5px] font-semibold text-foreground transition-colors hover:bg-card disabled:opacity-50"
                    >
                      {verifying ? "Cek…" : "Cek Nama"}
                    </button>
                  </div>
                  {verifiedName && (
                    <p className="mt-1.5 flex items-center gap-1.5 font-mono text-[11.5px] text-success-strong">
                      <CheckCircle2 className="size-3.5" aria-hidden />
                      Terdeteksi: {verifiedName}
                    </p>
                  )}
                </div>

                <div>
                  <label htmlFor="account-holder" className="text-[13px] font-medium text-foreground">
                    Nama pemilik rekening
                  </label>
                  <input
                    id="account-holder"
                    type="text"
                    required
                    minLength={3}
                    value={accountHolder}
                    onChange={(event) => setAccountHolder(event.target.value)}
                    placeholder="Sesuai buku tabungan"
                    className={inputClass}
                  />
                </div>

                <label className="flex cursor-pointer items-center gap-2.5 text-[13px] text-muted-foreground">
                  <input
                    type="checkbox"
                    checked={isDefault}
                    onChange={(event) => setIsDefault(event.target.checked)}
                    className="size-4 accent-primary"
                  />
                  Jadikan rekening utama
                </label>

                {errorMsg && (
                  <p
                    role="alert"
                    className="flex items-start gap-2 rounded-xl border border-danger/25 bg-danger-soft px-3.5 py-2.5 text-[12.5px] text-danger-strong"
                  >
                    <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden />
                    <span>{errorMsg}</span>
                  </p>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex h-12 w-full items-center justify-center gap-1.5 rounded-xl bg-primary text-[14px] font-semibold text-primary-foreground transition-colors hover:bg-primary-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary active:translate-y-px disabled:pointer-events-none disabled:bg-surface-strong disabled:text-subtle-foreground"
                >
                  <Plus className="size-4" aria-hidden />
                  {submitting ? "Menyimpan…" : "Simpan Rekening"}
                </button>
              </form>
            </section>

            <section className="rounded-2xl border border-border bg-card p-5 sm:p-6 lg:col-span-7">
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-[15.5px] font-semibold tracking-[-0.01em] text-foreground">
                  Rekening tersimpan
                </h2>
                {!loading && (
                  <span className="font-mono text-[10.5px] uppercase tracking-[0.12em] text-subtle-foreground">
                    {accounts.length} rekening
                  </span>
                )}
              </div>

              {loading ? (
                <div className="mt-5 space-y-2">
                  <div className="h-16 animate-pulse rounded-xl bg-surface" />
                  <div className="h-16 animate-pulse rounded-xl bg-surface" />
                </div>
              ) : accounts.length === 0 ? (
                <div className="mt-5 rounded-xl border border-dashed border-border-strong px-6 py-12 text-center">
                  <p className="text-[13.5px] font-medium text-foreground">Belum ada rekening pencairan</p>
                  <p className="mt-1 text-[12.5px] text-muted-foreground">
                    Tambahkan lewat formulir di samping untuk mulai menerima pencairan.
                  </p>
                </div>
              ) : (
                <ul className="mt-4 divide-y divide-border border-t border-border">
                  {accounts.map((account) => (
                    <li key={account.id} className="flex items-center justify-between gap-3 py-4">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded-md bg-surface px-2 py-0.5 font-mono text-[11px] font-semibold text-foreground">
                            {account.bank_code}
                          </span>
                          <span className="font-mono text-[13.5px] font-medium tabular-nums text-foreground">
                            {account.account_number}
                          </span>
                          {account.is_default && <StatusPill tone="success">Utama</StatusPill>}
                        </div>
                        <p className="mt-1 truncate text-[12.5px] text-muted-foreground">{account.account_holder}</p>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        {!account.is_default && (
                          <button
                            type="button"
                            onClick={() => handleSetDefault(account.id)}
                            disabled={busyDefaultId === account.id}
                            className="inline-flex h-9 items-center gap-1 rounded-lg border border-border-strong bg-card px-2.5 text-[12px] font-medium text-foreground transition-colors hover:bg-surface disabled:opacity-50"
                          >
                            <Star className="size-3.5" aria-hidden />
                            {busyDefaultId === account.id ? "…" : "Jadikan Utama"}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleDelete(account.id)}
                          disabled={busyDeleteId === account.id}
                          aria-label={`Hapus rekening ${account.bank_code} ${account.account_number}`}
                          className="grid size-9 shrink-0 place-items-center rounded-lg border border-border text-muted-foreground transition-colors hover:border-danger/40 hover:bg-danger-soft hover:text-danger-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-50"
                        >
                          <Trash2 className="size-4" aria-hidden />
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        )}
      </main>
    </>
  );
}
