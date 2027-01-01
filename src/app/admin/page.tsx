"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { RefreshCw, ShieldAlert, AlertCircle } from "lucide-react";
import { formatRupiah } from "@/lib/fee-calculator";
import type { BlacklistIdentifierType } from "@/types/escrow";

interface OpenDisputeItem {
  id: string;
  reason: string;
  created_at: string;
  transactions: {
    tx_code: string;
    title: string;
    item_amount: number;
    buyer_total: number;
    seller_net: number;
    status: string;
  } | null;
}

interface FailedPayoutItem {
  id: string;
  tx_code: string;
  title: string;
  seller_net: number;
  payout_error: string | null;
}

interface ReconciliationMetrics {
  expectedEscrow: number;
  ledgerEscrow: number;
  variance: number;
  unbalancedTransactions: number;
}

export default function AdminPage() {
  const [disputes, setDisputes] = useState<OpenDisputeItem[]>([]);
  const [failedPayouts, setFailedPayouts] = useState<FailedPayoutItem[]>([]);
  const [recon, setRecon] = useState<ReconciliationMetrics | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Per-dispute resolve form state
  const [notesMap, setNotesMap] = useState<Record<string, string>>({});
  const [blEnabledMap, setBlEnabledMap] = useState<Record<string, boolean>>({});
  const [blTypeMap, setBlTypeMap] = useState<
    Record<string, BlacklistIdentifierType>
  >({});
  const [blValueMap, setBlValueMap] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/admin/overview");
      const json = (await res.json()) as {
        ok: boolean;
        data?: {
          openDisputes: OpenDisputeItem[];
          failedPayouts: FailedPayoutItem[];
          reconciliation: ReconciliationMetrics;
        };
        error?: { message: string };
      };
      if (!res.ok || !json.ok || !json.data) {
        setErrorMsg(json.error?.message ?? "Gagal memuat Admin Center");
        return;
      }
      setDisputes(json.data.openDisputes);
      setFailedPayouts(json.data.failedPayouts);
      setRecon(json.data.reconciliation);
    } catch {
      setErrorMsg("Kesalahan jaringan saat memuat Admin Center");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  async function handleResolve(
    disputeId: string,
    decision: "RESOLVED_RELEASE" | "RESOLVED_REFUND"
  ) {
    const adminNotes = (notesMap[disputeId] ?? "").trim();
    if (adminNotes.length < 20) {
      setErrorMsg("Catatan putusan admin wajib minimal 20 karakter.");
      return;
    }

    setBusyId(disputeId);
    setErrorMsg(null);

    try {
      const blacklistEnabled = blEnabledMap[disputeId];
      const blValue = (blValueMap[disputeId] ?? "").trim();
      const body: Record<string, unknown> = { decision, adminNotes };

      if (blacklistEnabled && blValue.length >= 3) {
        body.blacklistTarget = {
          identifierType: blTypeMap[disputeId] ?? "BANK_ACCOUNT",
          identifierValue: blValue,
          reason: `Blacklist dari mediasi dispute: ${adminNotes.slice(0, 120)}`,
        };
      }

      const res = await fetch(`/api/admin/disputes/${disputeId}/resolve`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const json = (await res.json()) as {
        ok: boolean;
        error?: { message: string };
      };

      if (!res.ok || !json.ok) {
        setErrorMsg(json.error?.message ?? "Gagal memutus sengketa");
        return;
      }
      await loadOverview();
    } finally {
      setBusyId(null);
    }
  }

  async function handleRetryPayout(txCode: string) {
    setBusyId(txCode);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/admin/payouts/${txCode}/retry`, {
        method: "POST",
      });
      const json = (await res.json()) as {
        ok: boolean;
        error?: { message: string };
      };
      if (!res.ok || !json.ok) {
        setErrorMsg(json.error?.message ?? "Retry disbursement gagal");
        return;
      }
      await loadOverview();
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-lg font-semibold tracking-tight text-[#F4F4F5]">
            Admin Dispute & Ledger Center
          </h1>
          <p className="text-xs text-[#71717A]">
            Mediasi sengketa, pemulihan payout gagal, dan rekonsiliasi ledger
          </p>
        </div>
        <button
          type="button"
          onClick={loadOverview}
          className="inline-flex items-center gap-1.5 rounded-md border border-[#222225] bg-[#111113] px-3 py-1.5 text-xs text-[#A1A1AA] hover:border-[#34343A] hover:text-[#F4F4F5]"
        >
          <RefreshCw className="h-3.5 w-3.5" strokeWidth={1.5} />
          Refresh
        </button>
      </div>

      {/* Ledger Reconciliation Strip */}
      {recon && (
        <div className="grid grid-cols-1 divide-y divide-[#222225] rounded-lg border border-[#222225] bg-[#111113] sm:grid-cols-3 sm:divide-x sm:divide-y-0">
          <div className="p-4">
            <p className="font-mono text-[11px] uppercase tracking-[0.08em] text-[#71717A]">
              Active Escrow Pool
            </p>
            <p className="mt-1 font-mono text-lg font-semibold tabular-nums text-[#F4F4F5]">
              {formatRupiah(recon.expectedEscrow)}
            </p>
          </div>
          <div className="p-4">
            <p className="font-mono text-[11px] uppercase tracking-[0.08em] text-[#71717A]">
              Open Disputes
            </p>
            <p className="mt-1 font-mono text-lg font-semibold tabular-nums text-[#F59E0B]">
              {disputes.length}
            </p>
          </div>
          <div className="p-4">
            <p className="font-mono text-[11px] uppercase tracking-[0.08em] text-[#71717A]">
              Ledger Variance
            </p>
            <p
              className={`mt-1 font-mono text-lg font-semibold tabular-nums ${
                recon.variance === 0 && recon.unbalancedTransactions === 0
                  ? "text-[#10B981]"
                  : "text-[#EF4444]"
              }`}
            >
              {formatRupiah(recon.variance)}
            </p>
          </div>
        </div>
      )}

      {errorMsg && (
        <div className="flex items-start gap-2 rounded-md border border-[#EF4444]/30 bg-[#18181B] px-3 py-2.5 text-xs text-[#EF4444]">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.5} />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Antrean Dispute OPEN */}
      <section className="space-y-3 rounded-lg border border-[#222225] bg-[#111113] p-5">
        <div className="flex items-center gap-2 border-b border-[#222225] pb-3">
          <ShieldAlert className="h-4 w-4 text-[#EF4444]" strokeWidth={1.5} />
          <h2 className="text-sm font-semibold text-[#F4F4F5]">
            Antrean Sengketa (OPEN)
          </h2>
        </div>

        {loading ? (
          <div className="h-24 animate-pulse rounded bg-[#18181B]" />
        ) : disputes.length === 0 ? (
          <p className="py-6 text-center text-xs text-[#71717A]">
            Tidak ada sengketa aktif saat ini.
          </p>
        ) : (
          <div className="space-y-4">
            {disputes.map((d) => (
              <div
                key={d.id}
                className="space-y-3 rounded-md border border-[#222225] bg-[#0A0A0B] p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-semibold text-[#F4F4F5]">
                      {d.transactions?.tx_code ?? "—"}
                    </span>
                    <span className="text-xs text-[#A1A1AA]">
                      {d.transactions?.title}
                    </span>
                  </div>
                  <div className="flex items-center gap-3 font-mono text-xs">
                    <span className="tabular-nums text-[#10B981]">
                      {d.transactions
                        ? formatRupiah(Number(d.transactions.buyer_total))
                        : "—"}
                    </span>
                    {d.transactions && (
                      <Link
                        href={`/tx/${d.transactions.tx_code}`}
                        className="rounded border border-[#222225] bg-[#18181B] px-2 py-1 text-[11px] text-[#F4F4F5] hover:border-[#34343A]"
                      >
                        Lihat Bukti Chat
                      </Link>
                    )}
                  </div>
                </div>

                <p className="rounded bg-[#111113] p-2.5 text-xs text-[#A1A1AA]">
                  Alasan Komplain: {d.reason}
                </p>

                <textarea
                  rows={2}
                  value={notesMap[d.id] ?? ""}
                  onChange={(e) =>
                    setNotesMap((prev) => ({ ...prev, [d.id]: e.target.value }))
                  }
                  placeholder="Catatan putusan Admin (wajib minimal 20 karakter)..."
                  className="w-full rounded-md border border-[#222225] bg-[#18181B] px-3 py-2 text-xs text-[#F4F4F5] placeholder-[#71717A] focus:border-[#34343A] focus:outline-none"
                />

                <div className="space-y-2 rounded-md border border-[#222225] bg-[#111113] p-3">
                  <label className="flex items-center gap-2 text-xs text-[#A1A1AA]">
                    <input
                      type="checkbox"
                      checked={Boolean(blEnabledMap[d.id])}
                      onChange={(e) =>
                        setBlEnabledMap((prev) => ({
                          ...prev,
                          [d.id]: e.target.checked,
                        }))
                      }
                      className="h-3.5 w-3.5 accent-[#EF4444]"
                    />
                    Tambahkan pelaku ke Blacklist Permanen
                  </label>

                  {blEnabledMap[d.id] && (
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                      <select
                        value={blTypeMap[d.id] ?? "BANK_ACCOUNT"}
                        onChange={(e) =>
                          setBlTypeMap((prev) => ({
                            ...prev,
                            [d.id]: e.target.value as BlacklistIdentifierType,
                          }))
                        }
                        className="rounded-md border border-[#222225] bg-[#18181B] px-2.5 py-1.5 font-mono text-xs text-[#F4F4F5]"
                      >
                        <option value="BANK_ACCOUNT">BANK_ACCOUNT</option>
                        <option value="EMAIL">EMAIL</option>
                        <option value="PHONE">PHONE</option>
                      </select>
                      <input
                        type="text"
                        value={blValueMap[d.id] ?? ""}
                        onChange={(e) =>
                          setBlValueMap((prev) => ({
                            ...prev,
                            [d.id]: e.target.value,
                          }))
                        }
                        placeholder="Nilai pengenal (rek/email/hp)"
                        className="rounded-md border border-[#222225] bg-[#18181B] px-2.5 py-1.5 font-mono text-xs text-[#F4F4F5] sm:col-span-2"
                      />
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={busyId === d.id}
                    onClick={() => handleResolve(d.id, "RESOLVED_RELEASE")}
                    className="rounded-md bg-[#10B981] px-3 py-1.5 text-xs font-semibold text-[#052E16] hover:bg-[#34D399] disabled:opacity-50"
                  >
                    Force Release ke Seller
                  </button>
                  <button
                    type="button"
                    disabled={busyId === d.id}
                    onClick={() => handleResolve(d.id, "RESOLVED_REFUND")}
                    className="rounded-md bg-[#EF4444] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#DC2626] disabled:opacity-50"
                  >
                    Force Refund ke Buyer
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Panel PAYOUT_FAILED */}
      <section className="space-y-3 rounded-lg border border-[#222225] bg-[#111113] p-5">
        <h2 className="border-b border-[#222225] pb-3 text-sm font-semibold text-[#F4F4F5]">
          Antrean Pencairan Gagal (PAYOUT_FAILED)
        </h2>

        {failedPayouts.length === 0 ? (
          <p className="py-4 text-center text-xs text-[#71717A]">
            Semua pencairan berjalan lancar. Tidak ada payout gagal.
          </p>
        ) : (
          <div className="divide-y divide-[#222225]">
            {failedPayouts.map((item) => (
              <div
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-3 py-3"
              >
                <div className="space-y-0.5">
                  <p className="font-mono text-xs font-semibold text-[#F4F4F5]">
                    {item.tx_code} · {formatRupiah(Number(item.seller_net))}
                  </p>
                  <p className="text-xs text-[#EF4444]">
                    {item.payout_error ?? "Disbursement gagal"}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={busyId === item.tx_code}
                  onClick={() => handleRetryPayout(item.tx_code)}
                  className="rounded-md border border-[#34343A] bg-[#18181B] px-3 py-1.5 text-xs font-medium text-[#F4F4F5] hover:bg-[#222225] disabled:opacity-50"
                >
                  {busyId === item.tx_code ? "Memproses..." : "Retry Disbursement"}
                </button>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
