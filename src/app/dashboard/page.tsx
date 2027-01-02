"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Plus } from "lucide-react";
import { AppHeader } from "@/components/app-header";
import { StatusBadge, StatusPill } from "@/components/status-badge";
import { formatDateTimeLabel, formatRupiah } from "@/lib/format";
import type { EscrowTransaction } from "@/types/escrow";

const ACTIVE_STATUSES: EscrowTransaction["status"][] = ["PENDING_PAYMENT", "FUNDED", "DELIVERED", "DISPUTED"];
type FilterTab = "ALL" | "ACTIVE" | "COMPLETED" | "DISPUTED";

export default function DashboardPage() {
  const [transactions, setTransactions] = useState<EscrowTransaction[]>([]);
  const [filter, setFilter] = useState<FilterTab>("ALL");
  const [loading, setLoading] = useState(true);
  const [unauthorized, setUnauthorized] = useState(false);

  useEffect(() => {
    fetch("/api/tx")
      .then(async (res) => {
        if (res.status === 401) {
          setUnauthorized(true);
          return;
        }
        const json = (await res.json()) as { ok: boolean; data?: { transactions: EscrowTransaction[] } };
        if (json.ok && json.data) setTransactions(json.data.transactions);
      })
      .catch(() => undefined)
      .finally(() => setLoading(false));
  }, []);

  const summary = useMemo(() => {
    const heldStatuses: EscrowTransaction["status"][] = ["FUNDED", "DELIVERED", "DISPUTED"];
    const active = transactions.filter((tx) => heldStatuses.includes(tx.status));
    return {
      total: transactions.length,
      held: active.reduce((sum, tx) => sum + Number(tx.buyer_total), 0),
      activeCount: active.length,
      completed: transactions.filter((tx) => tx.status === "COMPLETED").length,
    };
  }, [transactions]);

  const filteredTransactions = useMemo(() => {
    if (filter === "ACTIVE") {
      return transactions.filter((tx) => ACTIVE_STATUSES.includes(tx.status));
    }
    if (filter === "COMPLETED") {
      return transactions.filter((tx) => tx.status === "COMPLETED" || tx.status === "REFUNDED");
    }
    if (filter === "DISPUTED") {
      return transactions.filter((tx) => tx.status === "DISPUTED");
    }
    return transactions;
  }, [transactions, filter]);

  return (
    <>
      <AppHeader />
      <main className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 lg:py-10">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="font-mono text-[10.5px] font-medium uppercase tracking-[0.18em] text-muted-foreground">
              Dasbor
            </p>
            <h1 className="mt-2 text-[28px] font-extrabold leading-tight tracking-[-0.03em] text-foreground">
              Riwayat transaksi
            </h1>
            <p className="mt-1.5 text-[14px] text-muted-foreground">
              Semua room escrow aktif &amp; selesai tempat kamu menjadi penjual atau pembeli.
            </p>
          </div>
          <Link
            href="/"
            className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-primary px-4 text-[13.5px] font-semibold text-primary-foreground transition-colors hover:bg-primary-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            <Plus className="size-4" aria-hidden />
            Buat Room Baru
          </Link>
        </div>

        {!loading && !unauthorized && (
          <dl className="mt-7 grid gap-3 sm:grid-cols-3">
            <div className="rounded-2xl border border-border bg-card p-5">
              <dt className="font-mono text-[10px] uppercase tracking-[0.14em] text-subtle-foreground">
                Dana ditahan aktif
              </dt>
              <dd className="mt-1.5 font-mono text-[24px] font-semibold leading-none tracking-tight tabular-nums text-foreground">
                {formatRupiah(summary.held)}
              </dd>
              <p className="mt-1.5 text-[12px] text-muted-foreground">{summary.activeCount} room berjalan</p>
            </div>
            <div className="rounded-2xl border border-border bg-card p-5">
              <dt className="font-mono text-[10px] uppercase tracking-[0.14em] text-subtle-foreground">Total room</dt>
              <dd className="mt-1.5 font-mono text-[24px] font-semibold leading-none tracking-tight tabular-nums text-foreground">
                {summary.total}
              </dd>
              <p className="mt-1.5 text-[12px] text-muted-foreground">Sepanjang riwayat akun</p>
            </div>
            <div className="rounded-2xl border border-border bg-card p-5">
              <dt className="font-mono text-[10px] uppercase tracking-[0.14em] text-subtle-foreground">Selesai</dt>
              <dd className="mt-1.5 font-mono text-[24px] font-semibold leading-none tracking-tight tabular-nums text-success-strong">
                {summary.completed}
              </dd>
              <p className="mt-1.5 text-[12px] text-muted-foreground">Dana diteruskan ke penjual</p>
            </div>
          </dl>
        )}

        {!loading && !unauthorized && transactions.length > 0 && (
          <div className="mt-6 flex flex-wrap gap-1.5" role="tablist" aria-label="Filter status transaksi">
            {(
              [
                { id: "ALL", label: "Semua" },
                { id: "ACTIVE", label: "Berjalan" },
                { id: "COMPLETED", label: "Selesai / Refund" },
                { id: "DISPUTED", label: "Sengketa" },
              ] as const
            ).map((tab) => {
              const active = filter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setFilter(tab.id)}
                  className={`h-9 rounded-full border px-3.5 text-[12.5px] font-medium transition-colors ${
                    active
                      ? "border-primary/30 bg-primary-soft text-primary-strong"
                      : "border-border bg-card text-muted-foreground hover:border-border-strong hover:text-foreground"
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        )}

        <section className="mt-4 overflow-hidden rounded-2xl border border-border bg-card">
          {loading ? (
            <div className="space-y-2 p-4">
              <div className="h-16 animate-pulse rounded-xl bg-surface" />
              <div className="h-16 animate-pulse rounded-xl bg-surface" />
              <div className="h-16 animate-pulse rounded-xl bg-surface" />
            </div>
          ) : unauthorized ? (
            <div className="flex flex-col items-center gap-3 px-6 py-14 text-center">
              <p className="text-[14px] font-semibold text-foreground">Masuk dulu untuk melihat riwayat</p>
              <p className="max-w-sm text-[13px] leading-relaxed text-muted-foreground">
                Room escrow terikat ke akunmu. Masuk atau daftar untuk melanjutkan.
              </p>
              <Link
                href="/auth?next=/dashboard"
                className="mt-1 inline-flex h-10 items-center rounded-xl bg-primary px-4 text-[13.5px] font-semibold text-primary-foreground transition-colors hover:bg-primary-strong"
              >
                Masuk
              </Link>
            </div>
          ) : filteredTransactions.length === 0 ? (
            <div className="flex flex-col items-center gap-3 px-6 py-14 text-center">
              <p className="text-[14px] font-semibold text-foreground">
                {transactions.length === 0 ? "Belum ada transaksi escrow" : "Tidak ada transaksi pada filter ini"}
              </p>
              <p className="max-w-sm text-[13px] leading-relaxed text-muted-foreground">
                {transactions.length === 0
                  ? "Buat room pertama, lalu bagikan link-nya ke pembeli."
                  : "Coba pilih tab filter lain untuk melihat seluruh riwayat."}
              </p>
              {transactions.length === 0 && (
                <Link
                  href="/"
                  className="mt-1 inline-flex h-10 items-center rounded-xl border border-border-strong bg-card px-4 text-[13.5px] font-semibold text-foreground transition-colors hover:bg-surface"
                >
                  Buat Room Pertama
                </Link>
              )}
            </div>
          ) : (
            <ul className="divide-y divide-border">
              {filteredTransactions.map((tx) => (
                <li key={tx.id}>
                  <Link
                    href={`/tx/${tx.tx_code}`}
                    className="group flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-4 transition-colors hover:bg-surface sm:px-5"
                  >
                    <span className="w-[126px] shrink-0 font-mono text-[12.5px] font-semibold tracking-wide tabular-nums text-foreground">
                      {tx.tx_code}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-2">
                        <span className="truncate text-[14px] font-medium text-foreground">{tx.title}</span>
                        {tx.viewer_role && (
                          <StatusPill tone={tx.viewer_role === "SELLER" ? "primary" : "neutral"} dot={false}>
                            {tx.viewer_role === "SELLER" ? "Penjual" : "Pembeli"}
                          </StatusPill>
                        )}
                      </span>
                      <span className="mt-0.5 block text-[12px] text-muted-foreground">
                        {formatDateTimeLabel(tx.created_at)}
                      </span>
                    </span>
                    <StatusBadge status={tx.status} />
                    <span className="w-[128px] text-right font-mono text-[13.5px] font-semibold tabular-nums text-foreground">
                      {formatRupiah(Number(tx.buyer_total))}
                    </span>
                    <ArrowUpRight
                      className="size-4 shrink-0 text-subtle-foreground transition-colors group-hover:text-primary"
                      aria-hidden
                    />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </main>
    </>
  );
}
