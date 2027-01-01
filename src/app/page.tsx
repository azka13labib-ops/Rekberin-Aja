"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { ArrowRight, Lock, AlertCircle, CheckCircle2 } from "lucide-react";
import { calculateEscrowBreakdown, formatRupiah } from "@/lib/fee-calculator";
import type { FeeBearer, PayoutAccount, PayoutMode } from "@/types/escrow";
import { createClient } from "@/lib/supabase/client";

const QUICK_AMOUNTS = [100_000, 250_000, 500_000, 1_500_000];

export default function HomePage() {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [rawAmount, setRawAmount] = useState("250000");
  const [feeBearer, setFeeBearer] = useState<FeeBearer>("BUYER");
  const [payoutMode, setPayoutMode] = useState<PayoutMode>("INSTANT_ON_DONE");
  const [holdHours, setHoldHours] = useState<0 | 6 | 12 | 24>(0);
  const [accounts, setAccounts] = useState<PayoutAccount[]>([]);
  const [selectedAccountId, setSelectedAccountId] = useState("");
  const [isLoggedIn, setIsLoggedIn] = useState<boolean | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    const supabase = createClient();
    supabase.auth.getUser().then(async ({ data }) => {
      if (!data.user) {
        setIsLoggedIn(false);
        return;
      }
      setIsLoggedIn(true);
      const res = await fetch("/api/payout-accounts");
      if (res.ok) {
        const json = (await res.json()) as {
          ok: boolean;
          data?: { accounts: PayoutAccount[] };
        };
        const list = json.data?.accounts ?? [];
        setAccounts(list);
        const def = list.find((a) => a.is_default) ?? list[0];
        if (def) setSelectedAccountId(def.id);
      }
    });
  }, []);

  const parsedAmount = useMemo(() => {
    const digits = rawAmount.replace(/[^0-9]/g, "");
    return digits ? Number(digits) : 0;
  }, [rawAmount]);

  const breakdown = useMemo(() => {
    try {
      return {
        data: calculateEscrowBreakdown(parsedAmount, feeBearer),
        error: null,
      };
    } catch (e) {
      return {
        data: null,
        error: e instanceof Error ? e.message.replace("VALIDATION_ERROR: ", "") : "Nominal tidak valid",
      };
    }
  }, [parsedAmount, feeBearer]);

  async function handleCreateRoom(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);

    if (!isLoggedIn) {
      router.push("/auth?next=/");
      return;
    }

    if (!selectedAccountId) {
      setErrorMsg("Tambahkan rekening pencairan terlebih dahulu di menu Rekening.");
      return;
    }

    if (!breakdown.data) {
      setErrorMsg(breakdown.error ?? "Nominal transaksi tidak valid.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/tx", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          description,
          itemAmount: parsedAmount,
          feeBearer,
          payoutMode,
          holdHours: payoutMode === "INSTANT_ON_DONE" ? 0 : holdHours || 6,
          sellerPayoutAccountId: selectedAccountId,
        }),
      });

      const json = (await res.json()) as {
        ok: boolean;
        data?: { tx_code: string };
        error?: { message: string };
      };

      if (!res.ok || !json.ok || !json.data) {
        setErrorMsg(json.error?.message ?? "Gagal membuat room transaksi.");
        return;
      }

      router.push(`/tx/${json.data.tx_code}`);
    } catch {
      setErrorMsg("Terjadi kesalahan jaringan. Coba lagi.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-start">
      {/* Kiri (5 Kolom): Headline + Live Escrow Flow Preview */}
      <section className="space-y-6 lg:col-span-5">
        <div className="space-y-3">
          <p className="font-mono text-[11px] uppercase tracking-[0.08em] text-[#71717A]">
            Escrow Terminal · v1.0
          </p>
          <h1 className="text-2xl font-semibold tracking-[-0.025em] text-[#F4F4F5] sm:text-3xl">
            Rekber Otomatis Berbasis Link.
            <br />
            Tanpa Admin Kloningan.
          </h1>
          <p className="text-sm leading-relaxed text-[#A1A1AA]">
            Buat room transaksi dalam 60 detik, verifikasi pembayaran instan via
            webhook, dan amankan bukti serah terima dalam log permanen.
          </p>
        </div>

        {/* Live Escrow Flow Preview */}
        <div className="rounded-lg border border-[#222225] bg-[#111113] p-4">
          <div className="mb-3 flex items-center justify-between border-b border-[#222225] pb-2.5">
            <span className="font-mono text-[11px] uppercase tracking-[0.08em] text-[#71717A]">
              Live Escrow Flow Preview
            </span>
            <span className="font-mono text-[11px] text-[#10B981]">
              {breakdown.data ? "INVARIANT OK" : "WAITING INPUT"}
            </span>
          </div>

          <div className="space-y-3 font-mono text-xs">
            <div className="flex items-center justify-between">
              <span className="text-[#A1A1AA]">01. Buyer Bayar (PG)</span>
              <span className="tabular-nums text-[#F4F4F5]">
                {breakdown.data ? formatRupiah(breakdown.data.buyerTotal) : "—"}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[#A1A1AA]">02. Tahan di ESCROW_POOL</span>
              <span className="tabular-nums text-[#10B981]">
                {breakdown.data ? formatRupiah(breakdown.data.buyerTotal) : "—"}
              </span>
            </div>
            <div className="border-t border-dashed border-[#27272A] pt-2.5">
              <div className="flex items-center justify-between">
                <span className="text-[#A1A1AA]">03. Cair ke Seller</span>
                <span className="tabular-nums font-semibold text-[#F4F4F5]">
                  {breakdown.data ? formatRupiah(breakdown.data.sellerNet) : "—"}
                </span>
              </div>
              <div className="mt-1.5 flex items-center justify-between">
                <span className="text-[#71717A]">04. Biaya Layanan</span>
                <span className="tabular-nums text-[#71717A]">
                  {breakdown.data ? formatRupiah(breakdown.data.adminFee) : "—"}
                </span>
              </div>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[11px] text-[#71717A]">
          <span className="inline-flex items-center gap-1">
            <Lock className="h-3 w-3 text-[#10B981]" strokeWidth={1.5} />
            Double-Entry Ledger
          </span>
          <span>·</span>
          <span>Immutable Log</span>
          <span>·</span>
          <span>Auto-Release 24h</span>
        </div>
      </section>

      {/* Kanan (7 Kolom): Form Buat Room Transaksi */}
      <section className="rounded-lg border border-[#222225] bg-[#111113] p-5 sm:p-6 lg:col-span-7">
        <div className="mb-5 flex items-center justify-between border-b border-[#222225] pb-4">
          <div>
            <h2 className="text-base font-semibold tracking-tight text-[#F4F4F5]">
              Buat Room Transaksi Baru
            </h2>
            <p className="text-xs text-[#71717A]">
              Nominal Rp50.000 – Rp100.000.000 (bilangan bulat Rupiah)
            </p>
          </div>
          {breakdown.data && !breakdown.data.allowVirtualAccount && (
            <span className="rounded-md border border-[#F59E0B]/30 bg-[#18181B] px-2 py-0.5 font-mono text-[11px] text-[#F59E0B]">
              QRIS ONLY (≤100K)
            </span>
          )}
        </div>

        <form onSubmit={handleCreateRoom} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-[11px] font-medium uppercase tracking-[0.08em] text-[#71717A]">
              Judul Barang / Akun / Jasa
            </label>
            <input
              type="text"
              required
              minLength={3}
              maxLength={120}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Contoh: Akun Roblox Blox Fruits Max Level"
              className="w-full rounded-md border border-[#222225] bg-[#18181B] px-3 py-2 text-sm text-[#F4F4F5] placeholder-[#71717A] transition-colors focus:border-[#34343A] focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-[11px] font-medium uppercase tracking-[0.08em] text-[#71717A]">
              Nominal Harga (Rp)
            </label>
            <input
              type="text"
              inputMode="numeric"
              required
              value={rawAmount}
              onChange={(e) => setRawAmount(e.target.value.replace(/[^0-9]/g, ""))}
              placeholder="250000"
              className="w-full rounded-md border border-[#222225] bg-[#18181B] px-3 py-2 font-mono text-sm tabular-nums text-[#F4F4F5] placeholder-[#71717A] transition-colors focus:border-[#34343A] focus:outline-none"
            />
            <div className="mt-2 flex flex-wrap gap-1.5">
              {QUICK_AMOUNTS.map((amt) => (
                <button
                  key={amt}
                  type="button"
                  onClick={() => setRawAmount(String(amt))}
                  className="rounded-md border border-[#222225] bg-[#18181B] px-2 py-1 font-mono text-[11px] tabular-nums text-[#A1A1AA] transition-colors hover:border-[#34343A] hover:text-[#F4F4F5]"
                >
                  {formatRupiah(amt)}
                </button>
              ))}
            </div>
            {breakdown.error && (
              <p className="mt-1.5 text-xs text-[#EF4444]">{breakdown.error}</p>
            )}
          </div>

          <div>
            <label className="mb-1.5 block text-[11px] font-medium uppercase tracking-[0.08em] text-[#71717A]">
              Penanggung Biaya Admin
            </label>
            <div className="grid grid-cols-3 gap-2">
              {(["BUYER", "SELLER", "SPLIT"] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setFeeBearer(mode)}
                  className={`rounded-md border px-3 py-2 font-mono text-xs font-medium transition-colors ${
                    feeBearer === mode
                      ? "border-[#F4F4F5] bg-[#F4F4F5] text-[#0A0A0B]"
                      : "border-[#222225] bg-[#18181B] text-[#A1A1AA] hover:border-[#34343A] hover:text-[#F4F4F5]"
                  }`}
                >
                  {mode}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-[11px] font-medium uppercase tracking-[0.08em] text-[#71717A]">
                Mode Pencairan
              </label>
              <select
                value={payoutMode}
                onChange={(e) => {
                  const val = e.target.value as PayoutMode;
                  setPayoutMode(val);
                  setHoldHours(val === "INSTANT_ON_DONE" ? 0 : 12);
                }}
                className="w-full rounded-md border border-[#222225] bg-[#18181B] px-3 py-2 text-xs text-[#F4F4F5] focus:border-[#34343A] focus:outline-none"
              >
                <option value="INSTANT_ON_DONE">INSTANT_ON_DONE (Langsung Cair)</option>
                <option value="HOLD_GARANSI">HOLD_GARANSI (Jeda Anti-HB)</option>
              </select>
            </div>

            {payoutMode === "HOLD_GARANSI" && (
              <div>
                <label className="mb-1.5 block text-[11px] font-medium uppercase tracking-[0.08em] text-[#71717A]">
                  Durasi Hold Garansi
                </label>
                <select
                  value={holdHours}
                  onChange={(e) =>
                    setHoldHours(Number(e.target.value) as 6 | 12 | 24)
                  }
                  className="w-full rounded-md border border-[#222225] bg-[#18181B] px-3 py-2 font-mono text-xs text-[#F4F4F5] focus:border-[#34343A] focus:outline-none"
                >
                  <option value={6}>6 Jam</option>
                  <option value={12}>12 Jam</option>
                  <option value={24}>24 Jam</option>
                </select>
              </div>
            )}
          </div>

          <div>
            <label className="mb-1.5 block text-[11px] font-medium uppercase tracking-[0.08em] text-[#71717A]">
              Catatan / Spesifikasi (Opsional)
            </label>
            <textarea
              rows={2}
              maxLength={1000}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Contoh: Email polos, unbind all device, siap ganti password"
              className="w-full rounded-md border border-[#222225] bg-[#18181B] px-3 py-2 text-xs text-[#F4F4F5] placeholder-[#71717A] focus:border-[#34343A] focus:outline-none"
            />
          </div>

          {isLoggedIn && (
            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label className="text-[11px] font-medium uppercase tracking-[0.08em] text-[#71717A]">
                  Rekening Tujuan Pencairan Seller
                </label>
                <Link
                  href="/settings/payout"
                  className="text-[11px] text-[#10B981] hover:underline"
                >
                  + Kelola Rekening
                </Link>
              </div>
              {accounts.length > 0 ? (
                <select
                  value={selectedAccountId}
                  onChange={(e) => setSelectedAccountId(e.target.value)}
                  className="w-full rounded-md border border-[#222225] bg-[#18181B] px-3 py-2 font-mono text-xs text-[#F4F4F5] focus:border-[#34343A] focus:outline-none"
                >
                  {accounts.map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {acc.bank_code} · {acc.account_number} ({acc.account_holder})
                    </option>
                  ))}
                </select>
              ) : (
                <div className="rounded-md border border-[#F59E0B]/30 bg-[#18181B] px-3 py-2 text-xs text-[#F59E0B]">
                  Anda belum memiliki rekening pencairan.{" "}
                  <Link href="/settings/payout" className="underline">
                    Tambah sekarang
                  </Link>
                </div>
              )}
            </div>
          )}

          {/* Receipt Breakdown */}
          {breakdown.data && (
            <div className="space-y-1.5 rounded-md border border-dashed border-[#27272A] bg-[#0A0A0B] p-3.5 font-mono text-xs">
              <div className="flex justify-between text-[#A1A1AA]">
                <span>Harga Barang</span>
                <span className="tabular-nums">
                  {formatRupiah(breakdown.data.itemAmount)}
                </span>
              </div>
              <div className="flex justify-between text-[#A1A1AA]">
                <span>Biaya Admin ({feeBearer})</span>
                <span className="tabular-nums">
                  {formatRupiah(breakdown.data.adminFee)}
                </span>
              </div>
              <div className="flex justify-between border-t border-dashed border-[#27272A] pt-1.5 text-[#F4F4F5]">
                <span>Total Bayar Buyer</span>
                <span className="tabular-nums font-semibold">
                  {formatRupiah(breakdown.data.buyerTotal)}
                </span>
              </div>
              <div className="flex justify-between text-[#10B981]">
                <span>Net Diterima Seller</span>
                <span className="tabular-nums font-semibold">
                  {formatRupiah(breakdown.data.sellerNet)}
                </span>
              </div>
            </div>
          )}

          {errorMsg && (
            <div className="flex items-start gap-2 rounded-md border border-[#EF4444]/30 bg-[#18181B] px-3 py-2 text-xs text-[#EF4444]">
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" strokeWidth={1.5} />
              <span>{errorMsg}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="flex w-full items-center justify-center gap-2 rounded-md bg-[#F4F4F5] px-4 py-2.5 text-xs font-semibold text-[#0A0A0B] transition-colors duration-150 hover:bg-white disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isLoggedIn === false ? (
              <>
                Masuk untuk Membuat Room
                <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.5} />
              </>
            ) : submitting ? (
              "Membuat Room..."
            ) : (
              <>
                <CheckCircle2 className="h-3.5 w-3.5" strokeWidth={1.5} />
                Buat Room & Generate Link
              </>
            )}
          </button>
        </form>
      </section>
    </div>
  );
}
