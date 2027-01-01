"use client";

import { useEffect, useState } from "react";
import { Plus, Trash2, AlertCircle } from "lucide-react";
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
  const [bankCode, setBankCode] = useState("BCA");
  const [accountNumber, setAccountNumber] = useState("");
  const [accountHolder, setAccountHolder] = useState("");
  const [isDefault, setIsDefault] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  async function loadAccounts() {
    setLoading(true);
    const res = await fetch("/api/payout-accounts");
    if (res.ok) {
      const json = (await res.json()) as {
        ok: boolean;
        data?: { accounts: PayoutAccount[] };
      };
      setAccounts(json.data?.accounts ?? []);
    }
    setLoading(false);
  }

  useEffect(() => {
    void loadAccounts();
  }, []);

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/payout-accounts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bankCode,
          accountNumber,
          accountHolder,
          isDefault,
        }),
      });
      const json = (await res.json()) as {
        ok: boolean;
        error?: { message: string };
      };
      if (!res.ok || !json.ok) {
        setErrorMsg(json.error?.message ?? "Gagal menambah rekening");
        return;
      }
      setAccountNumber("");
      setAccountHolder("");
      await loadAccounts();
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete(id: string) {
    setErrorMsg(null);
    const res = await fetch(`/api/payout-accounts?id=${id}`, {
      method: "DELETE",
    });
    const json = (await res.json()) as {
      ok: boolean;
      error?: { message: string };
    };
    if (!res.ok || !json.ok) {
      setErrorMsg(json.error?.message ?? "Gagal menghapus rekening");
      return;
    }
    await loadAccounts();
  }

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      <section className="rounded-lg border border-[#222225] bg-[#111113] p-5 lg:col-span-5">
        <h1 className="text-base font-semibold tracking-tight text-[#F4F4F5]">
          Tambah Rekening Pencairan
        </h1>
        <p className="mt-1 text-xs text-[#71717A]">
          Rekening yang diawali <code className="font-mono text-[#A1A1AA]">0000</code> akan menyimulasikan gagal payout di Sandbox.
        </p>

        <form onSubmit={handleAdd} className="mt-4 space-y-3.5">
          <div>
            <label className="mb-1.5 block text-[11px] font-medium uppercase tracking-[0.08em] text-[#71717A]">
              Bank / E-Wallet
            </label>
            <select
              value={bankCode}
              onChange={(e) => setBankCode(e.target.value)}
              className="w-full rounded-md border border-[#222225] bg-[#18181B] px-3 py-2 font-mono text-xs text-[#F4F4F5] focus:border-[#34343A] focus:outline-none"
            >
              {BANK_OPTIONS.map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1.5 block text-[11px] font-medium uppercase tracking-[0.08em] text-[#71717A]">
              Nomor Rekening / HP
            </label>
            <input
              type="text"
              required
              pattern="[0-9]{5,25}"
              value={accountNumber}
              onChange={(e) => setAccountNumber(e.target.value.replace(/[^0-9]/g, ""))}
              placeholder="1234567890"
              className="w-full rounded-md border border-[#222225] bg-[#18181B] px-3 py-2 font-mono text-sm tabular-nums text-[#F4F4F5] placeholder-[#71717A] focus:border-[#34343A] focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-[11px] font-medium uppercase tracking-[0.08em] text-[#71717A]">
              Nama Pemilik Rekening
            </label>
            <input
              type="text"
              required
              minLength={3}
              value={accountHolder}
              onChange={(e) => setAccountHolder(e.target.value)}
              placeholder="Sesuai buku tabungan"
              className="w-full rounded-md border border-[#222225] bg-[#18181B] px-3 py-2 text-sm text-[#F4F4F5] placeholder-[#71717A] focus:border-[#34343A] focus:outline-none"
            />
          </div>

          <label className="flex items-center gap-2 text-xs text-[#A1A1AA]">
            <input
              type="checkbox"
              checked={isDefault}
              onChange={(e) => setIsDefault(e.target.checked)}
              className="h-3.5 w-3.5 rounded border-[#34343A] bg-[#18181B] accent-[#10B981]"
            />
            Jadikan rekening utama
          </label>

          {errorMsg && (
            <div className="flex items-start gap-2 rounded-md border border-[#EF4444]/30 bg-[#18181B] px-3 py-2 text-xs text-[#EF4444]">
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" strokeWidth={1.5} />
              <span>{errorMsg}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="flex w-full items-center justify-center gap-1.5 rounded-md bg-[#F4F4F5] px-4 py-2 text-xs font-semibold text-[#0A0A0B] transition-colors hover:bg-white disabled:opacity-50"
          >
            <Plus className="h-3.5 w-3.5" strokeWidth={1.5} />
            {submitting ? "Menyimpan..." : "Simpan Rekening"}
          </button>
        </form>
      </section>

      <section className="rounded-lg border border-[#222225] bg-[#111113] p-5 lg:col-span-7">
        <h2 className="mb-4 text-base font-semibold tracking-tight text-[#F4F4F5]">
          Daftar Rekening Tersimpan
        </h2>

        {loading ? (
          <div className="space-y-2">
            <div className="h-12 animate-pulse rounded-md bg-[#18181B]" />
            <div className="h-12 animate-pulse rounded-md bg-[#18181B]" />
          </div>
        ) : accounts.length === 0 ? (
          <div className="rounded-md border border-dashed border-[#27272A] p-6 text-center text-xs text-[#71717A]">
            Belum ada rekening pencairan terdaftar.
          </div>
        ) : (
          <div className="divide-y divide-[#222225] border-t border-b border-[#222225]">
            {accounts.map((acc) => (
              <div
                key={acc.id}
                className="flex items-center justify-between py-3 transition-colors hover:bg-[#141417]"
              >
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-semibold text-[#F4F4F5]">
                      {acc.bank_code}
                    </span>
                    <span className="font-mono text-xs tabular-nums text-[#A1A1AA]">
                      {acc.account_number}
                    </span>
                    {acc.is_default && (
                      <span className="rounded border border-[#10B981]/30 px-1.5 py-0.5 font-mono text-[10px] text-[#10B981]">
                        DEFAULT
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-[#71717A]">{acc.account_holder}</p>
                </div>

                <button
                  type="button"
                  onClick={() => handleDelete(acc.id)}
                  className="rounded-md border border-[#222225] p-1.5 text-[#71717A] transition-colors hover:border-[#EF4444]/40 hover:text-[#EF4444]"
                  title="Hapus rekening"
                >
                  <Trash2 className="h-3.5 w-3.5" strokeWidth={1.5} />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
