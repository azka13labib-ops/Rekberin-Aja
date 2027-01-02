"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { AlertCircle, ArrowUpRight, Ban, RefreshCw, ShieldAlert, Trash2, Users, Wallet } from "lucide-react";
import { AppHeader } from "@/components/app-header";
import { formatDateTimeLabel, formatRupiah } from "@/lib/format";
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
  status: string;
  buyer_total: number;
  seller_net: number;
  payout_error: string | null;
}

interface ReconciliationMetrics {
  expectedEscrow: number;
  ledgerEscrow: number;
  variance: number;
  unbalancedTransactions: number;
}

interface BlacklistItem {
  id: string;
  identifier_type: BlacklistIdentifierType;
  identifier_value: string;
  reason: string;
  created_at: string;
}

interface AdminUserItem {
  id: string;
  email: string;
  full_name: string | null;
  role: string;
  is_banned: boolean;
  created_at: string;
}

export default function AdminPage() {
  const [disputes, setDisputes] = useState<OpenDisputeItem[]>([]);
  const [failedPayouts, setFailedPayouts] = useState<FailedPayoutItem[]>([]);
  const [blacklist, setBlacklist] = useState<BlacklistItem[]>([]);
  const [usersList, setUsersList] = useState<AdminUserItem[]>([]);
  const [recon, setRecon] = useState<ReconciliationMetrics | null>(null);
  const [loading, setLoading] = useState(true);
  const [forbidden, setForbidden] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [newBlType, setNewBlType] = useState<BlacklistIdentifierType>("BANK_ACCOUNT");
  const [newBlValue, setNewBlValue] = useState("");
  const [newBlReason, setNewBlReason] = useState("");

  const [notesMap, setNotesMap] = useState<Record<string, string>>({});
  const [blEnabledMap, setBlEnabledMap] = useState<Record<string, boolean>>({});
  const [blTypeMap, setBlTypeMap] = useState<Record<string, BlacklistIdentifierType>>({});
  const [blValueMap, setBlValueMap] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/admin/overview");
      if (res.status === 401 || res.status === 403) {
        setForbidden(true);
        return;
      }
      const json = (await res.json()) as {
        ok: boolean;
        data?: {
          openDisputes: OpenDisputeItem[];
          failedPayouts: FailedPayoutItem[];
          blacklistedAccounts?: BlacklistItem[];
          users?: AdminUserItem[];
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
      setBlacklist(json.data.blacklistedAccounts ?? []);
      setUsersList(json.data.users ?? []);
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

  async function handleResolve(disputeId: string, decision: "RESOLVED_RELEASE" | "RESOLVED_REFUND") {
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
      const json = (await res.json()) as { ok: boolean; error?: { message: string } };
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
      const res = await fetch(`/api/admin/payouts/${txCode}/retry`, { method: "POST" });
      const json = (await res.json()) as { ok: boolean; error?: { message: string } };
      if (!res.ok || !json.ok) {
        setErrorMsg(json.error?.message ?? "Retry disbursement gagal");
        return;
      }
      await loadOverview();
    } finally {
      setBusyId(null);
    }
  }

  async function handleAddBlacklist(event: React.FormEvent) {
    event.preventDefault();
    setBusyId("add-bl");
    setErrorMsg(null);
    try {
      const res = await fetch("/api/admin/blacklist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          identifierType: newBlType,
          identifierValue: newBlValue,
          reason: newBlReason,
        }),
      });
      const json = (await res.json()) as { ok: boolean; error?: { message: string } };
      if (!res.ok || !json.ok) {
        setErrorMsg(json.error?.message ?? "Gagal menambah blacklist");
        return;
      }
      setNewBlValue("");
      setNewBlReason("");
      await loadOverview();
    } finally {
      setBusyId(null);
    }
  }

  async function handleDeleteBlacklist(id: string) {
    setBusyId(id);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/admin/blacklist?id=${id}`, { method: "DELETE" });
      const json = (await res.json()) as { ok: boolean; error?: { message: string } };
      if (!res.ok || !json.ok) {
        setErrorMsg(json.error?.message ?? "Gagal menghapus blacklist");
        return;
      }
      await loadOverview();
    } finally {
      setBusyId(null);
    }
  }

  async function handleToggleUserBan(userId: string, nextBanned: boolean) {
    setBusyId(userId);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/admin/users", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId, isBanned: nextBanned }),
      });
      const json = (await res.json()) as { ok: boolean; error?: { message: string } };
      if (!res.ok || !json.ok) {
        setErrorMsg(json.error?.message ?? "Gagal mengubah status user");
        return;
      }
      await loadOverview();
    } finally {
      setBusyId(null);
    }
  }

  const inputClass =
    "rounded-lg border border-border bg-card px-3 py-2 text-[12.5px] text-foreground outline-none transition-colors placeholder:text-subtle-foreground focus:border-primary focus:ring-4 focus:ring-primary/10";

  return (
    <>
      <AppHeader />
      <main className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 lg:py-10">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="font-mono text-[10.5px] font-medium uppercase tracking-[0.18em] text-muted-foreground">
              Konsol Admin
            </p>
            <h1 className="mt-2 text-[28px] font-extrabold leading-tight tracking-[-0.03em] text-foreground">
              Sengketa &amp; rekonsiliasi ledger
            </h1>
            <p className="mt-1.5 text-[14px] text-muted-foreground">
              Mediasi komplain, pemulihan payout gagal, dan pencocokan saldo escrow.
            </p>
          </div>
          {!forbidden && (
            <button
              type="button"
              onClick={loadOverview}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-border-strong bg-card px-4 text-[13px] font-semibold text-foreground transition-colors hover:bg-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <RefreshCw className="size-3.5" aria-hidden />
              Refresh
            </button>
          )}
        </div>

        {forbidden ? (
          <div className="mt-8 rounded-2xl border border-border bg-card px-6 py-14 text-center">
            <p className="text-[14px] font-semibold text-foreground">Konsol ini khusus admin</p>
            <p className="mx-auto mt-1.5 max-w-sm text-[13px] leading-relaxed text-muted-foreground">
              Masuk dengan akun ber-role ADMIN untuk meninjau sengketa dan ledger.
            </p>
            <Link
              href="/auth?next=/admin"
              className="mt-4 inline-flex h-10 items-center rounded-xl bg-primary px-4 text-[13.5px] font-semibold text-primary-foreground transition-colors hover:bg-primary-strong"
            >
              Masuk
            </Link>
          </div>
        ) : (
          <>
            {recon && (
              <dl className="mt-8 grid gap-3 sm:grid-cols-3">
                <div className="rounded-2xl border border-border bg-card p-5">
                  <dt className="font-mono text-[10px] uppercase tracking-[0.14em] text-subtle-foreground">
                    Active escrow pool
                  </dt>
                  <dd className="mt-1.5 font-mono text-[24px] font-semibold leading-none tracking-tight tabular-nums text-foreground">
                    {formatRupiah(recon.expectedEscrow)}
                  </dd>
                  <p className="mt-1.5 text-[12px] text-muted-foreground">
                    Saldo ledger {formatRupiah(recon.ledgerEscrow)}
                  </p>
                </div>
                <div className="rounded-2xl border border-border bg-card p-5">
                  <dt className="font-mono text-[10px] uppercase tracking-[0.14em] text-subtle-foreground">
                    Sengketa terbuka
                  </dt>
                  <dd className="mt-1.5 font-mono text-[24px] font-semibold leading-none tracking-tight tabular-nums text-warning-strong">
                    {disputes.length}
                  </dd>
                  <p className="mt-1.5 text-[12px] text-muted-foreground">Menunggu putusan admin</p>
                </div>
                <div className="rounded-2xl border border-border bg-card p-5">
                  <dt className="font-mono text-[10px] uppercase tracking-[0.14em] text-subtle-foreground">
                    Selisih ledger
                  </dt>
                  <dd
                    className={`mt-1.5 font-mono text-[24px] font-semibold leading-none tracking-tight tabular-nums ${
                      recon.variance === 0 && recon.unbalancedTransactions === 0
                        ? "text-success-strong"
                        : "text-danger-strong"
                    }`}
                  >
                    {formatRupiah(recon.variance)}
                  </dd>
                  <p className="mt-1.5 text-[12px] text-muted-foreground">
                    {recon.unbalancedTransactions} transaksi tidak seimbang
                  </p>
                </div>
              </dl>
            )}

            {errorMsg && (
              <p
                role="alert"
                className="mt-5 flex items-start gap-2 rounded-xl border border-danger/25 bg-danger-soft px-3.5 py-2.5 text-[12.5px] text-danger-strong"
              >
                <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden />
                <span>{errorMsg}</span>
              </p>
            )}

            <section className="mt-6 rounded-2xl border border-border bg-card">
              <div className="flex items-center justify-between gap-3 border-b border-border px-5 py-4">
                <div className="flex items-center gap-2">
                  <ShieldAlert className="size-4 text-danger" aria-hidden />
                  <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-foreground">Antrean sengketa</h2>
                </div>
                <span className="font-mono text-[10.5px] uppercase tracking-[0.12em] text-subtle-foreground">
                  {disputes.length} open
                </span>
              </div>

              {loading ? (
                <div className="space-y-2 p-4">
                  <div className="h-24 animate-pulse rounded-xl bg-surface" />
                  <div className="h-24 animate-pulse rounded-xl bg-surface" />
                </div>
              ) : disputes.length === 0 ? (
                <p className="px-5 py-12 text-center text-[13px] text-muted-foreground">
                  Tidak ada sengketa aktif saat ini.
                </p>
              ) : (
                <div className="space-y-4 p-4 sm:p-5">
                  {disputes.map((dispute) => (
                    <article key={dispute.id} className="rounded-xl border border-border bg-background p-4 sm:p-5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-2.5">
                          <span className="font-mono text-[12.5px] font-semibold tracking-wide tabular-nums text-foreground">
                            {dispute.transactions?.tx_code ?? "—"}
                          </span>
                          <span className="truncate text-[13.5px] text-muted-foreground">
                            {dispute.transactions?.title}
                          </span>
                        </div>
                        <div className="flex items-center gap-3">
                          <span className="font-mono text-[13px] font-semibold tabular-nums text-foreground">
                            {dispute.transactions ? formatRupiah(Number(dispute.transactions.buyer_total)) : "—"}
                          </span>
                          {dispute.transactions && (
                            <Link
                              href={`/tx/${dispute.transactions.tx_code}`}
                              className="inline-flex items-center gap-1 rounded-lg border border-border-strong bg-card px-2.5 py-1.5 text-[12px] font-medium text-foreground transition-colors hover:bg-surface"
                            >
                              Lihat bukti chat
                              <ArrowUpRight className="size-3.5" aria-hidden />
                            </Link>
                          )}
                        </div>
                      </div>

                      <p className="mt-3 rounded-xl bg-surface px-3.5 py-3 text-[13px] leading-relaxed text-muted-foreground">
                        <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-subtle-foreground">
                          Alasan komplain · {formatDateTimeLabel(dispute.created_at)}
                        </span>
                        <span className="mt-1 block text-foreground">{dispute.reason}</span>
                      </p>

                      <label htmlFor={`notes-${dispute.id}`} className="mt-4 block text-[12.5px] font-medium text-foreground">
                        Catatan putusan admin
                      </label>
                      <textarea
                        id={`notes-${dispute.id}`}
                        rows={2}
                        value={notesMap[dispute.id] ?? ""}
                        onChange={(event) => setNotesMap((prev) => ({ ...prev, [dispute.id]: event.target.value }))}
                        placeholder="Wajib minimal 20 karakter — jadi bagian permanen log putusan."
                        className={`mt-1.5 w-full resize-y ${inputClass}`}
                      />

                      <div className="mt-3 rounded-xl border border-border bg-surface p-3.5">
                        <label className="flex cursor-pointer items-center gap-2.5 text-[12.5px] text-muted-foreground">
                          <input
                            type="checkbox"
                            checked={Boolean(blEnabledMap[dispute.id])}
                            onChange={(event) =>
                              setBlEnabledMap((prev) => ({ ...prev, [dispute.id]: event.target.checked }))
                            }
                            className="size-4 accent-danger"
                          />
                          Tambahkan pelaku ke blacklist permanen
                        </label>

                        {blEnabledMap[dispute.id] && (
                          <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
                            <select
                              aria-label="Jenis pengenal blacklist"
                              value={blTypeMap[dispute.id] ?? "BANK_ACCOUNT"}
                              onChange={(event) =>
                                setBlTypeMap((prev) => ({
                                  ...prev,
                                  [dispute.id]: event.target.value as BlacklistIdentifierType,
                                }))
                              }
                              className={`font-mono ${inputClass}`}
                            >
                              <option value="BANK_ACCOUNT">BANK_ACCOUNT</option>
                              <option value="EMAIL">EMAIL</option>
                              <option value="PHONE">PHONE</option>
                            </select>
                            <input
                              type="text"
                              aria-label="Nilai pengenal blacklist"
                              value={blValueMap[dispute.id] ?? ""}
                              onChange={(event) =>
                                setBlValueMap((prev) => ({ ...prev, [dispute.id]: event.target.value }))
                              }
                              placeholder="Rekening / email / nomor HP"
                              className={`font-mono sm:col-span-2 ${inputClass}`}
                            />
                          </div>
                        )}
                      </div>

                      <div className="mt-4 flex flex-wrap gap-2">
                        <button
                          type="button"
                          disabled={busyId === dispute.id}
                          onClick={() => handleResolve(dispute.id, "RESOLVED_RELEASE")}
                          className="inline-flex h-10 items-center rounded-xl bg-success px-4 text-[13px] font-semibold text-white transition-colors hover:bg-success-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary active:translate-y-px disabled:pointer-events-none disabled:opacity-50"
                        >
                          Force release ke penjual
                        </button>
                        <button
                          type="button"
                          disabled={busyId === dispute.id}
                          onClick={() => handleResolve(dispute.id, "RESOLVED_REFUND")}
                          className="inline-flex h-10 items-center rounded-xl bg-danger px-4 text-[13px] font-semibold text-white transition-colors hover:bg-danger-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary active:translate-y-px disabled:pointer-events-none disabled:opacity-50"
                        >
                          Force refund ke pembeli
                        </button>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </section>

            <section className="mt-6 rounded-2xl border border-border bg-card">
              <div className="flex items-center justify-between gap-3 border-b border-border px-5 py-4">
                <div className="flex items-center gap-2">
                  <Wallet className="size-4 text-warning" aria-hidden />
                  <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-foreground">
                    Antrean pencairan gagal
                  </h2>
                </div>
                <span className="font-mono text-[10.5px] uppercase tracking-[0.12em] text-subtle-foreground">
                  {failedPayouts.length} payout
                </span>
              </div>

              {failedPayouts.length === 0 ? (
                <p className="px-5 py-10 text-center text-[13px] text-muted-foreground">
                  Semua pencairan berjalan lancar. Tidak ada payout gagal.
                </p>
              ) : (
                <ul className="divide-y divide-border">
                  {failedPayouts.map((item) => (
                    <li
                      key={item.id}
                      className="flex flex-wrap items-center justify-between gap-3 px-5 py-4"
                    >
                      <div className="min-w-0">
                        <p className="font-mono text-[13px] font-semibold tabular-nums text-foreground">
                          {item.tx_code} ·{" "}
                          {item.status === "REFUNDED"
                            ? `REFUND ${formatRupiah(Number(item.buyer_total))}`
                            : `PAYOUT ${formatRupiah(Number(item.seller_net))}`}
                        </p>
                        <p className="mt-0.5 truncate text-[12.5px] text-danger-strong">
                          {item.payout_error ?? "Disbursement gagal"}
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={busyId === item.tx_code}
                        onClick={() => handleRetryPayout(item.tx_code)}
                        className="inline-flex h-10 items-center rounded-xl border border-border-strong bg-card px-4 text-[13px] font-semibold text-foreground transition-colors hover:bg-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-50"
                      >
                        {busyId === item.tx_code ? "Memproses…" : "Retry disbursement"}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {/* Manajemen Blacklist */}
            <section className="mt-6 rounded-2xl border border-border bg-card">
              <div className="flex items-center justify-between gap-3 border-b border-border px-5 py-4">
                <div className="flex items-center gap-2">
                  <Ban className="size-4 text-danger" aria-hidden />
                  <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-foreground">
                    Daftar Blacklist Permanen
                  </h2>
                </div>
                <span className="font-mono text-[10.5px] uppercase tracking-[0.12em] text-subtle-foreground">
                  {blacklist.length} entri
                </span>
              </div>

              <form onSubmit={handleAddBlacklist} className="grid gap-2 border-b border-border p-4 sm:grid-cols-12 sm:p-5">
                <select
                  aria-label="Jenis pengenal"
                  value={newBlType}
                  onChange={(e) => setNewBlType(e.target.value as BlacklistIdentifierType)}
                  className={`font-mono sm:col-span-3 ${inputClass}`}
                >
                  <option value="BANK_ACCOUNT">BANK_ACCOUNT</option>
                  <option value="EMAIL">EMAIL</option>
                  <option value="PHONE">PHONE</option>
                </select>
                <input
                  type="text"
                  required
                  minLength={3}
                  value={newBlValue}
                  onChange={(e) => setNewBlValue(e.target.value)}
                  placeholder="No. rekening / email / HP"
                  className={`font-mono sm:col-span-3 ${inputClass}`}
                />
                <input
                  type="text"
                  required
                  minLength={5}
                  value={newBlReason}
                  onChange={(e) => setNewBlReason(e.target.value)}
                  placeholder="Alasan pemblokiran"
                  className={`sm:col-span-4 ${inputClass}`}
                />
                <button
                  type="submit"
                  disabled={busyId === "add-bl"}
                  className="inline-flex h-10 items-center justify-center rounded-xl bg-danger px-4 text-[12.5px] font-semibold text-white hover:bg-danger-strong disabled:opacity-50 sm:col-span-2"
                >
                  Blokir
                </button>
              </form>

              {blacklist.length === 0 ? (
                <p className="px-5 py-8 text-center text-[13px] text-muted-foreground">
                  Belum ada pengenal yang diblokir.
                </p>
              ) : (
                <ul className="divide-y divide-border">
                  {blacklist.map((item) => (
                    <li key={item.id} className="flex items-center justify-between gap-3 px-5 py-3.5">
                      <div className="min-w-0">
                        <p className="font-mono text-[12.5px] font-semibold text-foreground">
                          [{item.identifier_type}] {item.identifier_value}
                        </p>
                        <p className="mt-0.5 truncate text-[12px] text-muted-foreground">{item.reason}</p>
                      </div>
                      <button
                        type="button"
                        disabled={busyId === item.id}
                        onClick={() => handleDeleteBlacklist(item.id)}
                        aria-label={`Hapus blacklist ${item.identifier_value}`}
                        className="grid size-9 shrink-0 place-items-center rounded-lg border border-border text-muted-foreground hover:border-danger/40 hover:bg-danger-soft hover:text-danger-strong disabled:opacity-50"
                      >
                        <Trash2 className="size-4" aria-hidden />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {/* Manajemen User (Ban / Unban) */}
            <section className="mt-6 rounded-2xl border border-border bg-card">
              <div className="flex items-center justify-between gap-3 border-b border-border px-5 py-4">
                <div className="flex items-center gap-2">
                  <Users className="size-4 text-primary" aria-hidden />
                  <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-foreground">
                    Daftar Pengguna
                  </h2>
                </div>
                <span className="font-mono text-[10.5px] uppercase tracking-[0.12em] text-subtle-foreground">
                  {usersList.length} akun
                </span>
              </div>

              <ul className="divide-y divide-border">
                {usersList.map((u) => (
                  <li key={u.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5">
                    <div className="min-w-0">
                      <p className="truncate font-mono text-[12.5px] font-semibold text-foreground">
                        {u.email}{" "}
                        <span className="ml-1 rounded bg-surface px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
                          {u.role}
                        </span>
                        {u.is_banned && (
                          <span className="ml-1 rounded bg-danger-soft px-1.5 py-0.5 text-[10px] font-semibold text-danger-strong">
                            BANNED
                          </span>
                        )}
                      </p>
                      <p className="mt-0.5 text-[12px] text-muted-foreground">{u.full_name ?? "—"}</p>
                    </div>
                    {u.role !== "ADMIN" && (
                      <button
                        type="button"
                        disabled={busyId === u.id}
                        onClick={() => handleToggleUserBan(u.id, !u.is_banned)}
                        className={`inline-flex h-9 items-center rounded-lg border px-3 text-[12px] font-semibold transition-colors disabled:opacity-50 ${
                          u.is_banned
                            ? "border-border-strong bg-card text-foreground hover:bg-surface"
                            : "border-danger/30 bg-danger-soft text-danger-strong hover:bg-danger/20"
                        }`}
                      >
                        {u.is_banned ? "Unban Akun" : "Ban Akun"}
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          </>
        )}
      </main>
    </>
  );
}
