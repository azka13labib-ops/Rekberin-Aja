"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Check,
  Copy,
  FileText,
  Lock,
  Paperclip,
  Send,
  ShieldAlert,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { formatRupiah } from "@/lib/fee-calculator";
import { PayoutBadge, StatusBadge } from "@/components/status-badge";
import type {
  DisputeRecord,
  EscrowTransaction,
  TransactionMessage,
} from "@/types/escrow";

type ViewerRole = "SELLER" | "BUYER" | "ADMIN" | "GUEST";

const CHECKLIST_ITEMS = [
  "Sudah login & cek spesifikasi akun/item sesuai kesepakatan",
  "Sudah ganti email utama & kata sandi dengan milik pribadi",
  "2FA lama sudah dimatikan & seluruh sesi perangkat lain sudah logout",
];

function formatCountdown(targetIso: string | null): string | null {
  if (!targetIso) return null;
  const diff = new Date(targetIso).getTime() - Date.now();
  if (diff <= 0) return "00:00:00";
  const hrs = Math.floor(diff / 3_600_000);
  const mins = Math.floor((diff % 3_600_000) / 60_000);
  const secs = Math.floor((diff % 60_000) / 1_000);
  return [hrs, mins, secs].map((n) => String(n).padStart(2, "0")).join(":");
}

export default function TransactionRoomPage() {
  const params = useParams<{ code: string }>();
  const txCode = (params.code ?? "").toUpperCase();

  const [tx, setTx] = useState<EscrowTransaction | null>(null);
  const [messages, setMessages] = useState<TransactionMessage[]>([]);
  const [dispute, setDispute] = useState<DisputeRecord | null>(null);
  const [viewerRole, setViewerRole] = useState<ViewerRole>("GUEST");
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  // Action states
  const [busyAction, setBusyAction] = useState(false);
  const [checklist, setChecklist] = useState<[boolean, boolean, boolean]>([
    false,
    false,
    false,
  ]);
  const [showDisputeForm, setShowDisputeForm] = useState(false);
  const [disputeReason, setDisputeReason] = useState("");

  // Chat states
  const [chatInput, setChatInput] = useState("");
  const [sendingMsg, setSendingMsg] = useState(false);
  const [uploadingFile, setUploadingFile] = useState(false);
  const [pendingAttachment, setPendingAttachment] = useState<{
    url: string;
    name: string;
  } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  // Countdown tick
  const [, setTick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setTick((t) => t + 1), 1000);
    return () => clearInterval(id);
  }, []);

  const fetchRoom = useCallback(async () => {
    try {
      const res = await fetch(`/api/tx/${txCode}`);
      const json = (await res.json()) as {
        ok: boolean;
        data?: {
          transaction: EscrowTransaction;
          messages: TransactionMessage[];
          dispute: DisputeRecord | null;
          viewerRole: ViewerRole;
        };
        error?: { message: string };
      };

      if (!res.ok || !json.ok || !json.data) {
        setErrorMsg(json.error?.message ?? "Gagal memuat room transaksi");
        return;
      }

      setTx(json.data.transaction);
      setMessages(json.data.messages);
      setDispute(json.data.dispute);
      setViewerRole(json.data.viewerRole);
      setErrorMsg(null);
    } catch {
      setErrorMsg("Gagal menghubungi server");
    } finally {
      setLoading(false);
    }
  }, [txCode]);

  useEffect(() => {
    void fetchRoom();
  }, [fetchRoom]);

  // Supabase Realtime subscription untuk chat & perubahan status transaksi
  useEffect(() => {
    if (!tx?.id || viewerRole === "GUEST") return;

    const supabase = createClient();
    const channel = supabase
      .channel(`room:${tx.id}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "transaction_messages",
          filter: `transaction_id=eq.${tx.id}`,
        },
        (payload) => {
          const newMsg = payload.new as TransactionMessage;
          setMessages((prev) =>
            prev.some((m) => m.id === newMsg.id) ? prev : [...prev, newMsg]
          );
        }
      )
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "transactions",
          filter: `id=eq.${tx.id}`,
        },
        () => {
          void fetchRoom();
        }
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [tx?.id, viewerRole, fetchRoom]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length]);

  const checkedCount = useMemo(
    () => checklist.filter(Boolean).length,
    [checklist]
  );
  const allChecked = checkedCount === 3;

  const activeCountdown = useMemo(() => {
    if (!tx) return null;
    if (tx.status === "PENDING_PAYMENT") {
      return {
        label: "Kedaluwarsa dalam",
        value: formatCountdown(tx.expires_at),
      };
    }
    if (tx.status === "DELIVERED" && tx.auto_release_at) {
      return {
        label: "Auto-Release dalam",
        value: formatCountdown(tx.auto_release_at),
      };
    }
    return null;
  }, [tx]);

  async function copyShareLink() {
    await navigator.clipboard.writeText(window.location.href);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  async function runAction(
    endpoint: string,
    payload?: Record<string, unknown>
  ) {
    setActionError(null);
    setBusyAction(true);
    try {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: payload ? JSON.stringify(payload) : undefined,
      });
      const json = (await res.json()) as {
        ok: boolean;
        error?: { message: string };
      };
      if (!res.ok || !json.ok) {
        setActionError(json.error?.message ?? "Aksi gagal diproses");
        return;
      }
      await fetchRoom();
    } catch {
      setActionError("Kesalahan jaringan saat memproses aksi");
    } finally {
      setBusyAction(false);
    }
  }

  async function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setActionError(null);
    setUploadingFile(true);

    try {
      const form = new FormData();
      form.append("file", file);
      const res = await fetch(`/api/tx/${txCode}/evidence`, {
        method: "POST",
        body: form,
      });
      const json = (await res.json()) as {
        ok: boolean;
        data?: { attachmentUrl: string; attachmentName: string };
        error?: { message: string };
      };
      if (!res.ok || !json.ok || !json.data) {
        setActionError(json.error?.message ?? "Gagal mengunggah lampiran");
        return;
      }
      setPendingAttachment({
        url: json.data.attachmentUrl,
        name: json.data.attachmentName,
      });
    } finally {
      setUploadingFile(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  async function handleSendMessage(e: React.FormEvent) {
    e.preventDefault();
    if (!chatInput.trim() && !pendingAttachment) return;
    setSendingMsg(true);
    setActionError(null);

    try {
      const res = await fetch(`/api/tx/${txCode}/messages`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: chatInput.trim() || `[Lampiran: ${pendingAttachment?.name}]`,
          attachmentUrl: pendingAttachment?.url,
          attachmentName: pendingAttachment?.name,
        }),
      });
      const json = (await res.json()) as {
        ok: boolean;
        data?: { message: TransactionMessage };
        error?: { message: string };
      };
      if (!res.ok || !json.ok || !json.data) {
        setActionError(json.error?.message ?? "Gagal mengirim pesan");
        return;
      }
      setChatInput("");
      setPendingAttachment(null);
      const sentMsg = json.data.message;
      setMessages((prev) =>
        prev.some((m) => m.id === sentMsg.id) ? prev : [...prev, sentMsg]
      );
    } finally {
      setSendingMsg(false);
    }
  }

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="h-16 animate-pulse rounded-lg border border-[#222225] bg-[#111113]" />
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="h-96 animate-pulse rounded-lg border border-[#222225] bg-[#111113] lg:col-span-5" />
          <div className="h-96 animate-pulse rounded-lg border border-[#222225] bg-[#111113] lg:col-span-7" />
        </div>
      </div>
    );
  }

  if (errorMsg || !tx) {
    return (
      <div className="mx-auto max-w-lg rounded-lg border border-[#EF4444]/30 bg-[#111113] p-6 text-center">
        <p className="text-sm font-medium text-[#EF4444]">
          {errorMsg ?? "Room transaksi tidak ditemukan"}
        </p>
        <Link
          href="/dashboard"
          className="mt-4 inline-block rounded-md border border-[#222225] bg-[#18181B] px-3 py-1.5 text-xs text-[#F4F4F5]"
        >
          Kembali ke Dashboard
        </Link>
      </div>
    );
  }

  const stepIndex =
    tx.status === "PENDING_PAYMENT"
      ? 1
      : tx.status === "FUNDED"
        ? 2
        : tx.status === "DELIVERED" || tx.status === "DISPUTED"
          ? 3
          : 4;

  const chatActive = ["FUNDED", "DELIVERED", "DISPUTED"].includes(tx.status);

  return (
    <div className="space-y-5">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#222225] bg-[#111113] px-4 py-3">
        <div className="flex items-center gap-3">
          <span className="font-mono text-sm font-semibold tracking-tight text-[#F4F4F5]">
            {tx.tx_code}
          </span>
          <button
            type="button"
            onClick={copyShareLink}
            className="inline-flex items-center gap-1 rounded border border-[#222225] bg-[#18181B] px-2 py-1 font-mono text-[11px] text-[#A1A1AA] hover:border-[#34343A] hover:text-[#F4F4F5]"
          >
            {copied ? (
              <>
                <Check className="h-3 w-3 text-[#10B981]" strokeWidth={1.5} />
                Tersalin
              </>
            ) : (
              <>
                <Copy className="h-3 w-3" strokeWidth={1.5} />
                Salin Link
              </>
            )}
          </button>
          <StatusBadge status={tx.status} />
        </div>

        <span className="font-mono text-[11px] uppercase tracking-[0.08em] text-[#71717A]">
          PERAN: {viewerRole}
        </span>
      </div>

      {/* Horizontal Stepper 01-04 */}
      <div className="grid grid-cols-4 gap-2 rounded-lg border border-[#222225] bg-[#111113] p-3 font-mono text-[11px]">
        {[
          { num: "01", label: "Dibuat" },
          { num: "02", label: "Dibayar" },
          { num: "03", label: "Dikirim" },
          { num: "04", label: "Selesai" },
        ].map((step, idx) => {
          const active = idx + 1 <= stepIndex && tx.status !== "CANCELLED";
          return (
            <div
              key={step.num}
              className={`flex items-center gap-2 border-t-2 pt-2 ${
                active
                  ? "border-[#10B981] text-[#F4F4F5]"
                  : "border-[#222225] text-[#71717A]"
              }`}
            >
              <span>{step.num}</span>
              <span className="truncate">{step.label}</span>
            </div>
          );
        })}
      </div>

      {/* Main Split Grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
        {/* Panel Kiri: Sticky Receipt & Control Deck */}
        <section className="space-y-4 lg:sticky lg:top-20 lg:col-span-5">
          <div className="rounded-lg border border-[#222225] bg-[#111113] p-5">
            <h1 className="text-base font-semibold tracking-tight text-[#F4F4F5]">
              {tx.title}
            </h1>
            {tx.description && (
              <p className="mt-1 text-xs leading-relaxed text-[#A1A1AA]">
                {tx.description}
              </p>
            )}

            <div className="mt-4 space-y-2 border-t border-dashed border-[#27272A] pt-4 font-mono text-xs">
              <div className="flex justify-between text-[#A1A1AA]">
                <span>Harga Barang</span>
                <span className="tabular-nums">
                  {formatRupiah(Number(tx.item_amount))}
                </span>
              </div>
              <div className="flex justify-between text-[#A1A1AA]">
                <span>Biaya Layanan ({tx.fee_bearer})</span>
                <span className="tabular-nums">
                  {formatRupiah(Number(tx.admin_fee))}
                </span>
              </div>
              <div className="flex justify-between border-t border-dashed border-[#27272A] pt-2 text-[#F4F4F5]">
                <span>Total Bayar Buyer</span>
                <span className="tabular-nums font-semibold">
                  {formatRupiah(Number(tx.buyer_total))}
                </span>
              </div>
              <div className="flex justify-between text-[#10B981]">
                <span>Net Terima Seller</span>
                <span className="tabular-nums font-semibold">
                  {formatRupiah(Number(tx.seller_net))}
                </span>
              </div>
            </div>

            {activeCountdown && (
              <div className="mt-4 flex items-center justify-between rounded-md border border-[#222225] bg-[#0A0A0B] px-3 py-2 font-mono text-xs">
                <span className="text-[#71717A]">{activeCountdown.label}</span>
                <span className="tabular-nums font-semibold text-[#F59E0B]">
                  {activeCountdown.value}
                </span>
              </div>
            )}

            {tx.status === "DISPUTED" && (
              <div className="mt-4 flex items-start gap-2 rounded-md border border-[#EF4444]/40 bg-[#18181B] px-3 py-2.5 text-xs text-[#EF4444]">
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.5} />
                <div>
                  <p className="font-semibold">Mediasi Admin — Timer Beku</p>
                  {dispute && (
                    <p className="mt-0.5 text-[#A1A1AA]">
                      Alasan: {dispute.reason}
                    </p>
                  )}
                </div>
              </div>
            )}

            {tx.status === "COMPLETED" && (
              <div className="mt-4 space-y-2 rounded-md border border-[#222225] bg-[#0A0A0B] p-3">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[11px] text-[#71717A]">
                    STATUS PENCAIRAN
                  </span>
                  <PayoutBadge status={tx.payout_status} />
                </div>
                {tx.payout_status === "FAILED" && (
                  <p className="text-xs text-[#F59E0B]">
                    Transaksi selesai! Pencairan sedang dalam penanganan
                    prioritas tim kami — dana Anda 100% aman.
                  </p>
                )}
              </div>
            )}
          </div>

          {/* Contextual Action Deck */}
          <div className="space-y-3 rounded-lg border border-[#222225] bg-[#111113] p-5">
            {actionError && (
              <div className="rounded-md border border-[#EF4444]/30 bg-[#18181B] px-3 py-2 text-xs text-[#EF4444]">
                {actionError}
              </div>
            )}

            {tx.status === "PENDING_PAYMENT" && viewerRole === "GUEST" && (
              <div className="space-y-3">
                <p className="text-xs text-[#A1A1AA]">
                  Masuk atau daftar untuk bergabung sebagai Pembeli di room ini.
                </p>
                <div className="flex gap-2">
                  <Link
                    href={`/auth?next=/tx/${tx.tx_code}`}
                    className="flex-1 rounded-md bg-[#F4F4F5] px-3 py-2 text-center text-xs font-semibold text-[#0A0A0B] hover:bg-white"
                  >
                    Masuk untuk Gabung
                  </Link>
                  {!tx.buyer_id && (
                    <button
                      type="button"
                      disabled={busyAction}
                      onClick={() => runAction(`/api/tx/${tx.tx_code}`)}
                      className="rounded-md border border-[#34343A] bg-[#18181B] px-3 py-2 text-xs font-medium text-[#F4F4F5] hover:bg-[#222225]"
                    >
                      Gabung Room
                    </button>
                  )}
                </div>
              </div>
            )}

            {tx.status === "PENDING_PAYMENT" && viewerRole === "BUYER" && (
              <div className="space-y-2.5">
                {tx.pg_payment_url?.includes("sim_pay=1") ? (
                  <button
                    type="button"
                    disabled={busyAction}
                    onClick={() =>
                      runAction(`/api/tx/${tx.tx_code}/simulate-pay`)
                    }
                    className="w-full rounded-md bg-[#10B981] px-4 py-2.5 text-xs font-semibold text-[#052E16] transition-colors hover:bg-[#34D399] disabled:opacity-50"
                  >
                    {busyAction
                      ? "Memverifikasi..."
                      : `Simulasi Bayar Lunas (${formatRupiah(Number(tx.buyer_total))})`}
                  </button>
                ) : (
                  <a
                    href={tx.pg_payment_url ?? "#"}
                    target="_blank"
                    rel="noreferrer"
                    className="block w-full rounded-md bg-[#10B981] px-4 py-2.5 text-center text-xs font-semibold text-[#052E16] transition-colors hover:bg-[#34D399]"
                  >
                    Bayar Sekarang ({formatRupiah(Number(tx.buyer_total))})
                  </a>
                )}
              </div>
            )}

            {tx.status === "PENDING_PAYMENT" && viewerRole === "SELLER" && (
              <p className="text-xs text-[#A1A1AA]">
                Bagikan link room ini ke Pembeli. Jangan serahkan akun sebelum
                status berubah menjadi <code className="font-mono text-[#10B981]">FUNDED</code>.
              </p>
            )}

            {tx.status === "FUNDED" && viewerRole === "SELLER" && (
              <button
                type="button"
                disabled={busyAction}
                onClick={() => runAction(`/api/tx/${tx.tx_code}/deliver`)}
                className="w-full rounded-md bg-[#F4F4F5] px-4 py-2.5 text-xs font-semibold text-[#0A0A0B] transition-colors hover:bg-white disabled:opacity-50"
              >
                {busyAction ? "Memproses..." : "Tandai Akun / Jasa Dikirim"}
              </button>
            )}

            {tx.status === "FUNDED" && viewerRole === "BUYER" && (
              <p className="text-xs text-[#A1A1AA]">
                Dana sudah aman di Escrow. Menunggu Penjual mengirimkan data
                akun/jasa di ruang chat di sebelah kanan.
              </p>
            )}

            {/* Checklist Serah Terima Wajib (3 Centang) untuk Buyer saat DELIVERED */}
            {tx.status === "DELIVERED" && viewerRole === "BUYER" && (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[11px] uppercase tracking-[0.08em] text-[#F4F4F5]">
                    Checklist Serah Terima Wajib
                  </span>
                  <span className="font-mono text-[11px] text-[#10B981]">
                    {checkedCount}/3
                  </span>
                </div>

                <div className="space-y-2">
                  {CHECKLIST_ITEMS.map((label, idx) => (
                    <label
                      key={label}
                      className="flex cursor-pointer items-start gap-2.5 rounded-md border border-[#222225] bg-[#18181B] p-2.5 text-xs text-[#A1A1AA] transition-colors hover:border-[#34343A]"
                    >
                      <input
                        type="checkbox"
                        checked={checklist[idx]}
                        onChange={() => {
                          const next: [boolean, boolean, boolean] = [
                            ...checklist,
                          ] as [boolean, boolean, boolean];
                          next[idx] = !next[idx];
                          setChecklist(next);
                        }}
                        className="mt-0.5 h-3.5 w-3.5 shrink-0 accent-[#10B981]"
                      />
                      <span>{label}</span>
                    </label>
                  ))}
                </div>

                <button
                  type="button"
                  disabled={!allChecked || busyAction}
                  onClick={() =>
                    runAction(`/api/tx/${tx.tx_code}/complete`, {
                      checklistConfirmed: true,
                      idempotencyKey: crypto.randomUUID(),
                    })
                  }
                  className="flex w-full items-center justify-center gap-2 rounded-md bg-[#10B981] px-4 py-2.5 text-xs font-semibold text-[#052E16] transition-colors hover:bg-[#34D399] disabled:cursor-not-allowed disabled:bg-[#18181B] disabled:text-[#71717A]"
                >
                  {!allChecked && <Lock className="h-3.5 w-3.5" strokeWidth={1.5} />}
                  {busyAction
                    ? "Mencairkan Dana..."
                    : "Done & Cairkan Dana ke Penjual"}
                </button>
              </div>
            )}

            {tx.status === "DELIVERED" && viewerRole === "SELLER" && (
              <p className="text-xs text-[#A1A1AA]">
                Menunggu Pembeli menyelesaikan checklist keamanan & menekan
                tombol Done, atau cair otomatis saat countdown berakhir.
              </p>
            )}

            {/* Tombol & Form Komplain / Dispute */}
            {(tx.status === "FUNDED" || tx.status === "DELIVERED") &&
              (viewerRole === "SELLER" || viewerRole === "BUYER") && (
                <div className="border-t border-[#222225] pt-3">
                  {!showDisputeForm ? (
                    <button
                      type="button"
                      onClick={() => setShowDisputeForm(true)}
                      className="flex w-full items-center justify-center gap-1.5 rounded-md border border-[#EF4444]/30 bg-[#18181B] px-3 py-2 text-xs font-medium text-[#EF4444] hover:border-[#EF4444]/60"
                    >
                      <AlertTriangle className="h-3.5 w-3.5" strokeWidth={1.5} />
                      Ajukan Komplain / Dispute
                    </button>
                  ) : (
                    <div className="space-y-2">
                      <textarea
                        rows={3}
                        minLength={10}
                        value={disputeReason}
                        onChange={(e) => setDisputeReason(e.target.value)}
                        placeholder="Jelaskan masalah secara detail (minimal 10 karakter)..."
                        className="w-full rounded-md border border-[#222225] bg-[#18181B] px-3 py-2 text-xs text-[#F4F4F5] placeholder-[#71717A] focus:border-[#34343A] focus:outline-none"
                      />
                      <div className="flex gap-2">
                        <button
                          type="button"
                          disabled={busyAction || disputeReason.trim().length < 10}
                          onClick={() =>
                            runAction(`/api/tx/${tx.tx_code}/dispute`, {
                              reason: disputeReason.trim(),
                            })
                          }
                          className="flex-1 rounded-md bg-[#EF4444] px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
                        >
                          Kirim Komplain
                        </button>
                        <button
                          type="button"
                          onClick={() => setShowDisputeForm(false)}
                          className="rounded-md border border-[#222225] bg-[#18181B] px-3 py-1.5 text-xs text-[#A1A1AA]"
                        >
                          Batal
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
          </div>
        </section>

        {/* Panel Kanan: Immutable Audit Log & Realtime Chat */}
        <section className="flex h-[560px] flex-col rounded-lg border border-[#222225] bg-[#111113] lg:col-span-7">
          <div className="flex items-center justify-between border-b border-[#222225] px-4 py-3">
            <div className="flex items-center gap-2">
              <Lock className="h-3.5 w-3.5 text-[#10B981]" strokeWidth={1.5} />
              <span className="text-xs font-semibold text-[#F4F4F5]">
                Ruang Bukti & Audit Log
              </span>
            </div>
            <span className="font-mono text-[11px] text-[#71717A]">
              APPEND-ONLY
            </span>
          </div>

          <div className="flex-1 space-y-3 overflow-y-auto p-4">
            {viewerRole === "GUEST" ? (
              <div className="flex h-full items-center justify-center text-center text-xs text-[#71717A]">
                Log & ruang chat terkunci. Hanya Penjual, Pembeli, dan Admin
                yang dapat mengakses.
              </div>
            ) : messages.length === 0 ? (
              <div className="flex h-full items-center justify-center text-xs text-[#71717A]">
                Belum ada aktivitas di ruang transaksi ini.
              </div>
            ) : (
              messages.map((msg) =>
                msg.is_system_log ? (
                  <div
                    key={msg.id}
                    className="flex items-start gap-2.5 border-l-2 border-[#27272A] pl-3 py-0.5 font-mono text-[11px] text-[#A1A1AA]"
                  >
                    <span className="shrink-0 text-[#71717A]">
                      {new Date(msg.created_at).toLocaleTimeString("id-ID", {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </span>
                    <span>[SYS] {msg.message}</span>
                  </div>
                ) : (
                  <div
                    key={msg.id}
                    className="rounded-md border border-[#222225] bg-[#18181B] p-3 text-xs"
                  >
                    <div className="mb-1 flex items-center justify-between font-mono text-[10px] text-[#71717A]">
                      <span>
                        {msg.sender_id === tx.seller_id
                          ? "SELLER"
                          : msg.sender_id === tx.buyer_id
                            ? "BUYER"
                            : "ADMIN"}
                      </span>
                      <span>
                        {new Date(msg.created_at).toLocaleTimeString("id-ID", {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </span>
                    </div>
                    <p className="whitespace-pre-wrap text-[#F4F4F5]">
                      {msg.message}
                    </p>
                    {msg.attachment_url && (
                      <a
                        href={msg.attachment_url}
                        target="_blank"
                        rel="noreferrer"
                        className="mt-2 inline-flex items-center gap-1.5 rounded border border-[#27272A] bg-[#111113] px-2 py-1 font-mono text-[11px] text-[#10B981] hover:border-[#34343A]"
                      >
                        <FileText className="h-3 w-3" strokeWidth={1.5} />
                        {msg.attachment_name ?? "Lampiran Bukti"}
                      </a>
                    )}
                  </div>
                )
              )
            )}
            <div ref={chatEndRef} />
          </div>

          <div className="border-t border-[#222225] p-3">
            {pendingAttachment && (
              <div className="mb-2 flex items-center justify-between rounded border border-[#10B981]/30 bg-[#18181B] px-2.5 py-1 font-mono text-[11px] text-[#10B981]">
                <span className="truncate">Lampiran: {pendingAttachment.name}</span>
                <button
                  type="button"
                  onClick={() => setPendingAttachment(null)}
                  className="ml-2 text-[#71717A] hover:text-[#F4F4F5]"
                >
                  Batal
                </button>
              </div>
            )}

            <form onSubmit={handleSendMessage} className="flex items-center gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,application/pdf"
                onChange={handleFileSelect}
                className="hidden"
              />
              <button
                type="button"
                disabled={!chatActive || uploadingFile || viewerRole === "GUEST"}
                onClick={() => fileInputRef.current?.click()}
                className="rounded-md border border-[#222225] bg-[#18181B] p-2 text-[#A1A1AA] hover:border-[#34343A] hover:text-[#F4F4F5] disabled:opacity-40"
                title="Unggah bukti (maks 5 MB)"
              >
                <Paperclip className="h-4 w-4" strokeWidth={1.5} />
              </button>

              <input
                type="text"
                disabled={!chatActive || viewerRole === "GUEST"}
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder={
                  chatActive
                    ? "Tulis pesan atau data akun..."
                    : "Chat aktif setelah pembayaran terverifikasi"
                }
                className="flex-1 rounded-md border border-[#222225] bg-[#18181B] px-3 py-2 text-xs text-[#F4F4F5] placeholder-[#71717A] focus:border-[#34343A] focus:outline-none disabled:opacity-50"
              />

              <button
                type="submit"
                disabled={!chatActive || sendingMsg || viewerRole === "GUEST"}
                className="inline-flex items-center gap-1.5 rounded-md bg-[#F4F4F5] px-3 py-2 text-xs font-semibold text-[#0A0A0B] hover:bg-white disabled:opacity-40"
              >
                <Send className="h-3.5 w-3.5" strokeWidth={1.5} />
                Kirim
              </button>
            </form>

            <p className="mt-2 font-mono text-[10px] text-[#71717A]">
              Append-only audit log — pesan & lampiran tidak dapat diubah atau
              dihapus.
            </p>
          </div>
        </section>
      </div>
    </div>
  );
}
