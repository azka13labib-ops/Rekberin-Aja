"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  BadgeCheck,
  Check,
  FileText,
  Flag,
  Lock,
  Paperclip,
  Send,
  ShieldAlert,
  Snowflake,
  TimerReset,
  Zap,
} from "lucide-react";
import { DealHeader } from "@/components/deal/deal-header";
import { DealStepper } from "@/components/deal/stepper";
import { Lightbox } from "@/components/lightbox";
import { PayoutBadge, StatusBadge, StatusPill } from "@/components/status-badge";
import { formatDateTimeLabel, formatRupiah, formatTimeLabel } from "@/lib/format";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";
import type { DisputeRecord, EscrowTransaction, PayoutAccount, TransactionMessage } from "@/types/escrow";

type ViewerRole = "SELLER" | "BUYER" | "ADMIN" | "GUEST";

const CHECKLIST_ITEMS = [
  "Sudah login & cek spesifikasi akun/item sesuai kesepakatan",
  "Sudah ganti email utama & kata sandi dengan milik pribadi",
  "2FA lama sudah dimatikan & seluruh sesi perangkat lain sudah logout",
];

const BEARER_NOTE: Record<EscrowTransaction["fee_bearer"], string> = {
  BUYER: "Ditanggung pembeli",
  SELLER: "Ditanggung penjual",
  SPLIT: "Dibagi rata 50:50",
};

function roleLabel(role: ViewerRole): string {
  if (role === "SELLER") return "Penjual";
  if (role === "BUYER") return "Pembeli";
  if (role === "ADMIN") return "Admin";
  return "Tamu";
}

export default function TransactionRoomPage() {
  const params = useParams<{ code: string }>();
  const txCode = (params.code ?? "").toUpperCase();

  const [tx, setTx] = useState<EscrowTransaction | null>(null);
  const [messages, setMessages] = useState<TransactionMessage[]>([]);
  const [dispute, setDispute] = useState<DisputeRecord | null>(null);
  const [viewerRole, setViewerRole] = useState<ViewerRole>("GUEST");
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [hasBuyer, setHasBuyer] = useState(false);
  const [parties, setParties] = useState<{ sellerName: string; buyerName: string | null } | null>(null);
  const [sellerPayoutAccount, setSellerPayoutAccount] = useState<{
    id: string;
    bank_code: string;
    account_number: string;
    account_holder: string;
  } | null>(null);
  const [myAccounts, setMyAccounts] = useState<PayoutAccount[]>([]);
  const [swapAccountId, setSwapAccountId] = useState("");
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const [busyAction, setBusyAction] = useState(false);
  const [checklist, setChecklist] = useState<[boolean, boolean, boolean]>([false, false, false]);
  const [showDisputeForm, setShowDisputeForm] = useState(false);
  const [disputeReason, setDisputeReason] = useState("");

  const [chatInput, setChatInput] = useState("");
  const [sendingMsg, setSendingMsg] = useState(false);
  const [uploadingFile, setUploadingFile] = useState(false);
  const [pendingAttachment, setPendingAttachment] = useState<{ url: string; name: string } | null>(null);
  const [lightboxSrc, setLightboxSrc] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const feedRef = useRef<HTMLDivElement | null>(null);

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
          isAuthenticated?: boolean;
          hasBuyer?: boolean;
          parties?: { sellerName: string; buyerName: string | null };
          sellerPayoutAccount?: {
            id: string;
            bank_code: string;
            account_number: string;
            account_holder: string;
          } | null;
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
      setIsAuthenticated(Boolean(json.data.isAuthenticated));
      setHasBuyer(Boolean(json.data.hasBuyer ?? json.data.transaction.buyer_id));
      setParties(json.data.parties ?? null);
      setSellerPayoutAccount(json.data.sellerPayoutAccount ?? null);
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

  useEffect(() => {
    if (!tx || tx.payout_status !== "FAILED") return;
    if (viewerRole !== "SELLER" && viewerRole !== "BUYER") return;
    fetch("/api/payout-accounts")
      .then((res) => res.json())
      .then((json: { ok: boolean; data?: { accounts: PayoutAccount[] } }) => {
        const list = json.data?.accounts ?? [];
        setMyAccounts(list);
        if (list[0]) setSwapAccountId(list[0].id);
      })
      .catch(() => undefined);
  }, [tx, viewerRole]);

  useEffect(() => {
    if (!tx?.id) return;
    const txId = tx.id;
    const isTerminal =
      tx.status === "COMPLETED" ||
      tx.status === "REFUNDED" ||
      tx.status === "CANCELLED";

    let active = true;
    let supabase: ReturnType<typeof createClient> | null = null;
    let channel: ReturnType<ReturnType<typeof createClient>["channel"]> | null = null;

    try {
      supabase = createClient();
    } catch {
      supabase = null;
    }

    if (supabase) {
      const client = supabase;
      void client.auth.getSession().then(({ data }) => {
        if (!active) return;
        if (data.session?.access_token) {
          client.realtime.setAuth(data.session.access_token);
        }

        const ch = client
          .channel(`room:${txId}`)
          .on(
            "postgres_changes",
            { event: "UPDATE", schema: "public", table: "transactions", filter: `id=eq.${txId}` },
            () => {
              void fetchRoom();
            }
          );

        if (viewerRole !== "GUEST") {
          ch.on(
            "postgres_changes",
            { event: "INSERT", schema: "public", table: "transaction_messages", filter: `transaction_id=eq.${txId}` },
            (payload) => {
              const newMsg = payload.new as TransactionMessage;
              if (newMsg.attachment_url?.startsWith("storage://evidence/")) {
                void fetchRoom();
                return;
              }
              setMessages((prev) => (prev.some((m) => m.id === newMsg.id) ? prev : [...prev, newMsg]));
            }
          );
        }

        channel = ch.subscribe();
      });
    }

    // Smart polling fallback tiap 3.5 detik saat tab aktif & transaksi berjalan
    // Menjamin update tetap realtime di HP/browser yang WebSocket-nya terputus
    const intervalId = !isTerminal
      ? window.setInterval(() => {
          if (document.visibilityState === "visible") {
            void fetchRoom();
          }
        }, 3500)
      : null;

    const handleResume = () => {
      if (document.visibilityState === "visible") {
        void fetchRoom();
      }
    };
    document.addEventListener("visibilitychange", handleResume);
    window.addEventListener("focus", handleResume);

    return () => {
      active = false;
      if (intervalId !== null) window.clearInterval(intervalId);
      document.removeEventListener("visibilitychange", handleResume);
      window.removeEventListener("focus", handleResume);
      if (supabase && channel) {
        void supabase.removeChannel(channel);
      }
    };
  }, [tx?.id, tx?.status, viewerRole, fetchRoom]);

  useEffect(() => {
    const node = feedRef.current;
    if (node) node.scrollTop = node.scrollHeight;
  }, [messages.length]);

  const checkedCount = useMemo(() => checklist.filter(Boolean).length, [checklist]);
  const allChecked = checkedCount === CHECKLIST_ITEMS.length;

  async function runAction(
    endpoint: string,
    payload?: Record<string, unknown>,
    method: "POST" | "PATCH" = "POST"
  ) {
    setActionError(null);
    setBusyAction(true);
    try {
      const res = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: payload ? JSON.stringify(payload) : undefined,
      });
      const json = (await res.json()) as { ok: boolean; error?: { message: string } };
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

  async function handleFileSelect(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    setActionError(null);
    setUploadingFile(true);
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await fetch(`/api/tx/${txCode}/evidence`, { method: "POST", body: form });
      const json = (await res.json()) as {
        ok: boolean;
        data?: { attachmentUrl: string; attachmentName: string };
        error?: { message: string };
      };
      if (!res.ok || !json.ok || !json.data) {
        setActionError(json.error?.message ?? "Gagal mengunggah lampiran");
        return;
      }
      setPendingAttachment({ url: json.data.attachmentUrl, name: json.data.attachmentName });
    } finally {
      setUploadingFile(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  async function handleSendMessage(event: React.FormEvent) {
    event.preventDefault();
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
      setMessages((prev) => (prev.some((m) => m.id === sentMsg.id) ? prev : [...prev, sentMsg]));
    } finally {
      setSendingMsg(false);
    }
  }

  if (loading) {
    return (
      <div className="min-h-dvh bg-background">
        <div className="h-14 border-b border-border" />
        <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6">
          <div className="h-8 w-full max-w-md animate-pulse rounded-lg bg-surface" />
          <div className="mt-6 grid gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
            <div className="h-[520px] animate-pulse rounded-2xl border border-border bg-surface" />
            <div className="h-[420px] animate-pulse rounded-2xl border border-border bg-surface" />
          </div>
        </div>
      </div>
    );
  }

  if (errorMsg || !tx) {
    return (
      <div className="min-h-dvh bg-background">
        <div className="mx-auto flex max-w-lg flex-col items-center px-4 py-24 text-center">
          <span className="grid size-12 place-items-center rounded-2xl bg-danger-soft text-danger-strong">
            <AlertCircle className="size-5" aria-hidden />
          </span>
          <p className="mt-4 text-[16px] font-semibold text-foreground">
            {errorMsg ?? "Room transaksi tidak ditemukan"}
          </p>
          <p className="mt-1.5 text-[13.5px] text-muted-foreground">
            Periksa kembali kode room atau minta penjual mengirim ulang link-nya.
          </p>
          <Link
            href="/dashboard"
            className="mt-5 inline-flex h-10 items-center rounded-xl border border-border-strong bg-card px-4 text-[13.5px] font-semibold text-foreground transition-colors hover:bg-surface"
          >
            Kembali ke Dasbor
          </Link>
        </div>
      </div>
    );
  }

  const currentStep =
    tx.status === "PENDING_PAYMENT" || tx.status === "CANCELLED"
      ? 0
      : tx.status === "FUNDED"
        ? 1
        : tx.status === "DELIVERED" || tx.status === "DISPUTED" || tx.status === "REFUNDED"
          ? 2
          : 3;
  const frozen = tx.status === "DISPUTED";
  const finished = tx.status === "COMPLETED";
  const chatActive = ["FUNDED", "DELIVERED", "DISPUTED"].includes(tx.status);
  const canDispute = (tx.status === "FUNDED" || tx.status === "DELIVERED") && (viewerRole === "SELLER" || viewerRole === "BUYER");
  const isHoldActive =
    tx.status === "DELIVERED" &&
    tx.payout_mode === "HOLD_GARANSI" &&
    Boolean(tx.auto_release_at) &&
    new Date(tx.auto_release_at as string).getTime() > Date.now();

  const shareUrl = typeof window === "undefined" ? "" : `${window.location.origin}/tx/${tx.tx_code}`;

  return (
    <div className="min-h-dvh overflow-x-clip bg-background">
      <DealHeader
        code={tx.tx_code}
        shareUrl={shareUrl}
        status={tx.status}
        payoutMode={tx.payout_mode}
        expiresAt={tx.expires_at}
        autoReleaseAt={tx.auto_release_at}
      />

      <div className="mx-auto w-full max-w-6xl px-3 sm:px-6">
        <div className="border-b border-border pb-3.5 pt-4 sm:pb-4 sm:pt-6">
          <DealStepper current={currentStep} frozen={frozen} finished={finished} />
        </div>

        <div className="grid gap-4 py-4 sm:gap-5 sm:py-6 lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start lg:gap-6">
          {/* Feed: audit log & chat */}
          <section className="order-2 flex min-w-0 flex-col overflow-hidden rounded-2xl border border-border bg-card lg:order-1 lg:sticky lg:top-20 lg:h-[calc(100dvh-7rem)]">
            <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3 sm:px-5 sm:py-3.5">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h2 className="text-[14.5px] font-semibold tracking-[-0.01em] text-foreground">
                    Log deal &amp; bukti
                  </h2>
                  <span className="inline-flex items-center gap-1 rounded-full bg-success-soft px-2 py-0.5 font-mono text-[10px] font-semibold text-success-strong">
                    <span className="size-1.5 rounded-full bg-success" aria-hidden />
                    Live
                  </span>
                </div>
                <p className="mt-0.5 truncate text-[12px] text-muted-foreground">
                  Percakapan, bukti, dan kejadian sistem — berurutan dan tidak dapat diubah.
                </p>
              </div>
              <StatusPill tone="neutral" dot={false} className="hidden shrink-0 sm:inline-flex">
                Append-only
              </StatusPill>
            </div>

            <div ref={feedRef} className="max-h-[52dvh] min-h-[240px] flex-1 space-y-3 overflow-y-auto px-3.5 py-3.5 sm:px-5 sm:py-4 lg:max-h-none">
              {viewerRole === "GUEST" ? (
                <div className="flex h-full min-h-[200px] flex-col items-center justify-center gap-2 text-center">
                  <Lock className="size-5 text-subtle-foreground" aria-hidden />
                  <p className="max-w-xs text-[13px] leading-relaxed text-muted-foreground">
                    Log &amp; ruang chat terkunci. Hanya penjual, pembeli, dan admin yang dapat mengakses.
                  </p>
                </div>
              ) : messages.length === 0 ? (
                <div className="flex h-full min-h-[200px] items-center justify-center text-center text-[13px] text-muted-foreground">
                  Belum ada aktivitas di ruang transaksi ini.
                </div>
              ) : (
                messages.map((msg) =>
                  msg.is_system_log ? (
                    <div
                      key={msg.id}
                      className="flex items-start gap-2.5 border-l-2 border-border-strong py-0.5 pl-3 font-mono text-[11px] leading-relaxed text-muted-foreground"
                    >
                      <span className="shrink-0 tabular-nums text-subtle-foreground">
                        {formatTimeLabel(msg.created_at)}
                      </span>
                      <span className="min-w-0 break-words">[SYS] {msg.message}</span>
                    </div>
                  ) : (
                    <div key={msg.id} className="rounded-xl border border-border bg-surface px-3.5 py-3">
                      <div className="mb-1.5 flex items-center justify-between gap-2 font-mono text-[10px] uppercase tracking-[0.1em] text-subtle-foreground">
                        <span>
                          {msg.sender_id === tx.seller_id
                            ? "Penjual"
                            : msg.sender_id === tx.buyer_id
                              ? "Pembeli"
                              : "Admin"}
                        </span>
                        <span className="tabular-nums">{formatTimeLabel(msg.created_at)}</span>
                      </div>
                      <p className="break-words whitespace-pre-wrap text-[13.5px] leading-relaxed text-foreground">{msg.message}</p>
                      {msg.attachment_url &&
                        (msg.attachment_url.match(/\.(png|jpe?g|webp|gif)(\?|$)/i) ? (
                          <button
                            type="button"
                            onClick={() => setLightboxSrc(msg.attachment_url)}
                            className="mt-2.5 block overflow-hidden rounded-lg border border-border bg-card text-left transition-colors hover:border-border-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                          >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={msg.attachment_url}
                              alt={msg.attachment_name ?? "Lampiran bukti"}
                              className="max-h-56 w-auto max-w-full object-contain"
                            />
                            <span className="flex items-center gap-1.5 border-t border-border px-2.5 py-1.5 font-mono text-[11px] text-muted-foreground">
                              <FileText className="size-3" aria-hidden />
                              {msg.attachment_name ?? "Lampiran bukti"}
                            </span>
                          </button>
                        ) : (
                          <a
                            href={msg.attachment_url}
                            target="_blank"
                            rel="noreferrer"
                            className="mt-2.5 inline-flex items-center gap-1.5 rounded-lg border border-border bg-card px-2.5 py-1.5 font-mono text-[11.5px] text-primary-strong transition-colors hover:border-primary/30"
                          >
                            <FileText className="size-3.5" aria-hidden />
                            {msg.attachment_name ?? "Lampiran bukti"}
                          </a>
                        ))}
                    </div>
                  )
                )
              )}
            </div>

            <div className="border-t border-border p-3.5 sm:px-5">
              {pendingAttachment && (
                <div className="mb-2.5 flex items-center justify-between gap-2 rounded-lg border border-primary/20 bg-primary-soft px-3 py-1.5 font-mono text-[11.5px] text-primary-strong">
                  <span className="truncate">Lampiran siap kirim: {pendingAttachment.name}</span>
                  <button
                    type="button"
                    onClick={() => setPendingAttachment(null)}
                    className="shrink-0 font-sans text-[11.5px] font-medium text-primary-strong underline-offset-2 hover:underline"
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
                  aria-label="Unggah bukti (maks 5 MB)"
                  className="grid size-11 shrink-0 place-items-center rounded-xl border border-border bg-card text-muted-foreground transition-colors hover:border-border-strong hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:pointer-events-none disabled:opacity-40 sm:size-10"
                >
                  <Paperclip className="size-4" aria-hidden />
                </button>

                <input
                  type="text"
                  disabled={!chatActive || viewerRole === "GUEST"}
                  value={chatInput}
                  onChange={(event) => setChatInput(event.target.value)}
                  placeholder={
                    chatActive
                      ? "Tulis pesan atau data akun…"
                      : viewerRole === "GUEST"
                        ? "Masuk sebagai pembeli untuk bergabung"
                        : "Chat aktif setelah pembayaran terverifikasi"
                  }
                  aria-label="Tulis pesan"
                  className="h-11 min-w-0 flex-1 rounded-xl border border-border bg-surface px-3.5 text-[16px] text-foreground outline-none transition-colors placeholder:text-subtle-foreground focus:border-primary focus:bg-card focus:ring-4 focus:ring-primary/10 disabled:opacity-60 sm:h-10 sm:text-[13.5px]"
                />

                <button
                  type="submit"
                  disabled={!chatActive || sendingMsg || viewerRole === "GUEST" || uploadingFile}
                  className="inline-flex h-11 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-primary px-3.5 text-[13px] font-semibold text-primary-foreground transition-colors hover:bg-primary-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:pointer-events-none disabled:bg-surface-strong disabled:text-subtle-foreground sm:h-10"
                >
                  <Send className="size-4 sm:size-3.5" aria-hidden />
                  <span className="hidden sm:inline">Kirim</span>
                </button>
              </form>

              <p className="mt-2 font-mono text-[10px] uppercase tracking-[0.1em] text-subtle-foreground">
                Append-only — pesan &amp; lampiran tidak dapat diubah atau dihapus
              </p>
            </div>
          </section>

          {/* Escrow slip */}
          <aside className="order-1 min-w-0 lg:order-2 lg:sticky lg:top-20">
            <section aria-label="Ringkasan escrow" className="rounded-2xl border border-border bg-card p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <StatusPill tone={viewerRole === "GUEST" ? "neutral" : "primary"} dot={false}>
                    Anda: {roleLabel(viewerRole)}
                  </StatusPill>
                  <StatusBadge status={tx.status} />
                </div>
                <span className="inline-flex items-center gap-1 font-mono text-[10px] uppercase tracking-[0.1em] text-subtle-foreground">
                  {tx.payout_mode === "HOLD_GARANSI" ? (
                    <TimerReset className="size-3" aria-hidden />
                  ) : (
                    <Zap className="size-3" aria-hidden />
                  )}
                  {tx.payout_mode === "HOLD_GARANSI" ? `Hold ${tx.hold_hours} jam` : "Cair instan"}
                </span>
              </div>

              <h1 className="mt-3 text-[18px] font-semibold leading-snug tracking-[-0.015em] text-foreground">
                {tx.title}
              </h1>
              {tx.description && (
                <p className="mt-1.5 text-[13px] leading-relaxed text-muted-foreground">{tx.description}</p>
              )}

              <p className="mt-4 font-mono text-[10px] uppercase tracking-[0.16em] text-subtle-foreground">
                {tx.status === "COMPLETED" ? "Total dana dicairkan" : "Total bayar pembeli"}
              </p>
              <p className="mt-1 font-mono text-[32px] font-semibold leading-none tracking-[-0.02em] tabular-nums text-foreground">
                {formatRupiah(Number(tx.buyer_total))}
              </p>

              <dl className="mt-4 space-y-2 border-t border-border pt-4 text-[13px]">
                <div className="flex items-baseline justify-between gap-3">
                  <dt className="text-muted-foreground">Harga barang</dt>
                  <dd className="font-mono font-medium tabular-nums text-foreground">
                    {formatRupiah(Number(tx.item_amount))}
                  </dd>
                </div>
                <div className="flex items-baseline justify-between gap-3">
                  <dt className="text-muted-foreground">
                    Biaya admin
                    <span className="ml-1 text-[11px] text-subtle-foreground">
                      · {BEARER_NOTE[tx.fee_bearer].toLowerCase()}
                    </span>
                  </dt>
                  <dd className="font-mono font-medium tabular-nums text-foreground">
                    {formatRupiah(Number(tx.admin_fee))}
                  </dd>
                </div>
                <div className="flex items-baseline justify-between gap-3 border-t border-dashed border-border-strong pt-2.5">
                  <dt className="font-medium text-foreground">Net seller</dt>
                  <dd className="font-mono font-semibold tabular-nums text-success-strong">
                    {formatRupiah(Number(tx.seller_net))}
                  </dd>
                </div>
                {parties && (
                  <div className="space-y-1.5 border-t border-border pt-2.5 text-[12.5px]">
                    <div className="flex items-baseline justify-between gap-3">
                      <dt className="text-muted-foreground">Penjual</dt>
                      <dd className="truncate font-medium text-foreground">{parties.sellerName}</dd>
                    </div>
                    <div className="flex items-baseline justify-between gap-3">
                      <dt className="text-muted-foreground">Pembeli</dt>
                      <dd className="truncate font-medium text-foreground">
                        {parties.buyerName ?? "Belum bergabung"}
                      </dd>
                    </div>
                  </div>
                )}
                {sellerPayoutAccount && (
                  <div className="rounded-lg border border-border bg-surface px-3 py-2 text-[11.5px]">
                    <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-subtle-foreground">
                      Rekening tujuan penjual
                    </p>
                    <p className="mt-0.5 font-mono font-medium text-foreground">
                      {sellerPayoutAccount.bank_code} · {sellerPayoutAccount.account_number}
                    </p>
                    <p className="text-muted-foreground">{sellerPayoutAccount.account_holder}</p>
                  </div>
                )}
              </dl>

              {actionError && (
                <p
                  role="alert"
                  className="mt-4 flex items-start gap-2 rounded-xl border border-danger/25 bg-danger-soft px-3.5 py-2.5 text-[12.5px] text-danger-strong"
                >
                  <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden />
                  <span>{actionError}</span>
                </p>
              )}

              {/* Checklist serah terima */}
              {tx.status === "DELIVERED" && (
                <div className="mt-5 border-t border-border pt-5">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-[13.5px] font-semibold text-foreground">Checklist serah terima</h2>
                    <span
                      className={cn(
                        "rounded-md px-1.5 py-0.5 font-mono text-[11px] font-semibold tabular-nums",
                        allChecked ? "bg-primary-soft text-primary-strong" : "bg-surface-strong text-muted-foreground"
                      )}
                    >
                      {checkedCount}/3
                    </span>
                  </div>
                  <ul className="-mx-2 mt-1.5">
                    {CHECKLIST_ITEMS.map((item, index) => {
                      const checked = checklist[index];
                      const locked = viewerRole !== "BUYER";
                      return (
                        <li key={item}>
                          <button
                            type="button"
                            role="checkbox"
                            aria-checked={checked}
                            disabled={locked}
                            onClick={() =>
                              setChecklist((prev) => {
                                const next: [boolean, boolean, boolean] = [...prev];
                                next[index] = !next[index];
                                return next;
                              })
                            }
                            className={cn(
                              "flex w-full items-start gap-2.5 rounded-lg px-2 py-2 text-left transition-colors hover:bg-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:pointer-events-none",
                              locked && "opacity-70"
                            )}
                          >
                            <span
                              aria-hidden
                              className={cn(
                                "mt-px grid size-[18px] shrink-0 place-items-center rounded-[5px] border transition-colors",
                                checked ? "border-primary bg-primary text-primary-foreground" : "border-border-strong bg-card"
                              )}
                            >
                              {checked && <Check className="size-3" strokeWidth={3.2} />}
                            </span>
                            <span
                              className={cn(
                                "text-[13px] leading-snug",
                                checked ? "text-foreground" : "text-muted-foreground"
                              )}
                            >
                              {item}
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}

              {/* Aksi kontekstual */}
              <div className="mt-5 border-t border-border pt-5">
                {tx.status === "PENDING_PAYMENT" && viewerRole === "GUEST" && (
                  <div className="space-y-3">
                    {hasBuyer ? (
                      <p className="rounded-xl border border-warning/25 bg-warning-soft px-3.5 py-2.5 text-[12.5px] leading-relaxed text-warning-strong">
                        Room ini sudah diisi oleh pembeli lain. Jika Anda pembeli tersebut, silakan masuk dengan akun yang digunakan.
                      </p>
                    ) : !isAuthenticated ? (
                      <>
                        <p className="text-[13px] leading-relaxed text-muted-foreground">
                          Masuk atau daftar akun terlebih dahulu untuk bergabung sebagai pembeli dan membuka akses pembayaran.
                        </p>
                        <Link
                          href={`/auth?next=/tx/${tx.tx_code}`}
                          className="inline-flex h-11 w-full items-center justify-center gap-1.5 rounded-xl bg-primary text-[13.5px] font-semibold text-primary-foreground transition-colors hover:bg-primary-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                        >
                          Masuk / Daftar untuk gabung
                          <ArrowRight className="size-4" aria-hidden />
                        </Link>
                      </>
                    ) : (
                      <>
                        <p className="text-[13px] leading-relaxed text-muted-foreground">
                          Periksa judul barang dan total bayar di atas. Klik tombol di bawah untuk mengunci posisi sebagai pembeli di room ini.
                        </p>
                        <button
                          type="button"
                          disabled={busyAction}
                          onClick={() => runAction(`/api/tx/${tx.tx_code}`)}
                          className="inline-flex h-11 w-full items-center justify-center gap-1.5 rounded-xl bg-primary text-[13.5px] font-semibold text-primary-foreground transition-colors hover:bg-primary-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-50"
                        >
                          {busyAction ? "Memproses…" : "Gabung sebagai Pembeli"}
                          <ArrowRight className="size-4" aria-hidden />
                        </button>
                      </>
                    )}
                  </div>
                )}

                {tx.status === "PENDING_PAYMENT" && viewerRole === "BUYER" && (
                  <>
                    {tx.pg_payment_url?.includes("sim_pay=1") ? (
                      <button
                        type="button"
                        disabled={busyAction}
                        onClick={() => runAction(`/api/tx/${tx.tx_code}/simulate-pay`)}
                        className="inline-flex h-11 w-full items-center justify-center gap-1.5 rounded-xl bg-primary text-[13.5px] font-semibold text-primary-foreground transition-colors hover:bg-primary-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-50"
                      >
                        {busyAction
                          ? "Memverifikasi…"
                          : `Simulasi bayar lunas (${formatRupiah(Number(tx.buyer_total))})`}
                      </button>
                    ) : (
                      <a
                        href={tx.pg_payment_url ?? "#"}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex h-11 w-full items-center justify-center rounded-xl bg-primary text-[13.5px] font-semibold text-primary-foreground transition-colors hover:bg-primary-strong"
                      >
                        Bayar sekarang ({formatRupiah(Number(tx.buyer_total))})
                      </a>
                    )}
                    <p className="mt-3 text-[12px] leading-relaxed text-muted-foreground">
                      Tagihan berakhir sesuai hitung mundur di atas. Dana otomatis masuk escrow setelah pembayaran
                      terverifikasi.
                    </p>
                    <button
                      type="button"
                      disabled={busyAction}
                      onClick={() => runAction(`/api/tx/${tx.tx_code}/leave`)}
                      className="mt-3 inline-flex h-9 w-full items-center justify-center rounded-xl border border-border-strong bg-card text-[12.5px] font-medium text-muted-foreground transition-colors hover:bg-surface hover:text-foreground disabled:opacity-50"
                    >
                      Keluar dari room (batal beli)
                    </button>
                  </>
                )}

                {tx.status === "PENDING_PAYMENT" && viewerRole === "SELLER" && (
                  <div className="space-y-3">
                    <div className="rounded-xl border border-border bg-surface px-3.5 py-3 text-[12.5px] leading-relaxed text-muted-foreground">
                      <p className="font-semibold text-foreground">
                        {hasBuyer
                          ? "Pembeli sudah bergabung — menunggu pembayaran"
                          : "Menunggu pembeli bergabung lewat link room"}
                      </p>
                      <p className="mt-1">
                        Bagikan link room ini ke pembeli. Jangan serahkan akun sebelum status berubah menjadi{" "}
                        <span className="font-mono text-[12px] font-semibold text-primary-strong">Dana ditahan</span>.
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={busyAction}
                      onClick={() => runAction(`/api/tx/${tx.tx_code}/cancel`)}
                      className="inline-flex h-10 w-full items-center justify-center rounded-xl border border-danger/25 bg-card text-[12.5px] font-semibold text-danger-strong transition-colors hover:bg-danger-soft disabled:opacity-50"
                    >
                      {busyAction ? "Membatalkan…" : "Batalkan room ini"}
                    </button>
                  </div>
                )}

                {tx.status === "FUNDED" && viewerRole === "SELLER" && (
                  <button
                    type="button"
                    disabled={busyAction}
                    onClick={() => runAction(`/api/tx/${tx.tx_code}/deliver`)}
                    className="inline-flex h-11 w-full items-center justify-center rounded-xl bg-primary text-[13.5px] font-semibold text-primary-foreground transition-colors hover:bg-primary-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-50"
                  >
                    {busyAction ? "Memproses…" : "Tandai akun / jasa dikirim"}
                  </button>
                )}

                {tx.status === "FUNDED" && viewerRole === "BUYER" && (
                  <p className="text-[13px] leading-relaxed text-muted-foreground">
                    Dana sudah aman di escrow. Menunggu penjual mengirim data akun/jasa di ruang chat.
                  </p>
                )}

                {tx.status === "DELIVERED" && viewerRole === "BUYER" && (
                  <div className="space-y-3">
                    {isHoldActive && tx.auto_release_at && (
                      <div className="rounded-xl border border-warning/25 bg-warning-soft px-3.5 py-3 text-[12.5px] leading-relaxed text-warning-strong">
                        <p className="font-semibold">Mode Hold Garansi ({tx.hold_hours} jam) aktif</p>
                        <p className="mt-1">
                          Dana terkunci sampai {formatDateTimeLabel(tx.auto_release_at)} untuk melindungi Anda dari risiko hackback. Jika terjadi masalah, segera ajukan komplain di bawah.
                        </p>
                      </div>
                    )}
                    <button
                      type="button"
                      disabled={!allChecked || busyAction || isHoldActive}
                      onClick={() =>
                        runAction(`/api/tx/${tx.tx_code}/complete`, {
                          checklistConfirmed: true,
                          idempotencyKey: crypto.randomUUID(),
                        })
                      }
                      className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-primary text-[13.5px] font-semibold text-primary-foreground transition-colors hover:bg-primary-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary active:translate-y-px disabled:pointer-events-none disabled:bg-surface-strong disabled:text-subtle-foreground"
                    >
                      {(!allChecked || isHoldActive) && <Lock className="size-4" aria-hidden />}
                      {isHoldActive
                        ? `Terkunci Hold Garansi (${tx.hold_hours} jam)`
                        : allChecked
                          ? busyAction
                            ? "Mencairkan dana…"
                            : "Done & cairkan dana ke penjual"
                          : `Lengkapi checklist dulu · ${checkedCount}/3`}
                    </button>
                  </div>
                )}

                {tx.status === "DELIVERED" && viewerRole === "SELLER" && (
                  <p className="text-[13px] leading-relaxed text-muted-foreground">
                    Menunggu pembeli menyelesaikan checklist serah terima &amp; menekan Done. Dana cair otomatis saat
                    hitung mundur auto-release berakhir.
                  </p>
                )}

                {tx.status === "DISPUTED" && (
                  <div className="rounded-xl border border-danger/20 bg-danger-soft p-4">
                    <p className="flex items-center gap-2 text-[13.5px] font-semibold text-danger-strong">
                      <Snowflake className="size-4" aria-hidden />
                      Dana dibekukan
                    </p>
                    <p className="mt-1 text-[12.5px] leading-relaxed text-danger-strong">
                      Pencairan dinonaktifkan selama mediasi dan timer auto-release dihentikan.
                    </p>
                    {dispute && (
                      <p className="mt-2.5 rounded-lg bg-card/70 px-3 py-2 text-[12.5px] leading-relaxed text-foreground">
                        <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-subtle-foreground">
                          Alasan komplain
                        </span>
                        <span className="mt-1 block">{dispute.reason}</span>
                      </p>
                    )}
                    {viewerRole === "ADMIN" && (
                      <Link
                        href="/admin"
                        className="mt-3 inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-xl border border-border-strong bg-card text-[13px] font-semibold text-foreground transition-colors hover:bg-surface"
                      >
                        Buka konsol mediasi
                      </Link>
                    )}
                  </div>
                )}

                {tx.status === "COMPLETED" && (
                  <>
                    <div className="rounded-xl border border-success/25 bg-success-soft p-4">
                      <div className="flex items-center justify-between gap-2">
                        <p className="flex items-center gap-2 text-[13.5px] font-semibold text-success-strong">
                          <BadgeCheck className="size-4" aria-hidden />
                          Dana telah dicairkan
                        </p>
                        <PayoutBadge status={tx.payout_status} />
                      </div>
                      <p className="mt-1 text-[12.5px] leading-relaxed text-success-strong">
                        {formatRupiah(Number(tx.seller_net))} diteruskan ke rekening penjual
                        {tx.completed_at ? ` · ${formatDateTimeLabel(tx.completed_at)}` : ""}.
                      </p>
                      {tx.payout_status === "FAILED" && (
                        <div className="mt-2.5 space-y-2 rounded-lg bg-card/90 p-3 text-[12px] leading-relaxed text-warning-strong">
                          <p>
                            Pencairan tertunda karena rekening gagal diproses — dana Anda 100% aman.
                          </p>
                          {viewerRole === "SELLER" && (
                            myAccounts.length > 0 ? (
                              <div className="space-y-2 pt-1">
                                <select
                                  aria-label="Pilih rekening pengganti"
                                  value={swapAccountId}
                                  onChange={(e) => setSwapAccountId(e.target.value)}
                                  className="h-9 w-full rounded-lg border border-border bg-card px-2.5 font-mono text-[11.5px] text-foreground"
                                >
                                  {myAccounts.map((acc) => (
                                    <option key={acc.id} value={acc.id}>
                                      {acc.bank_code} · {acc.account_number} ({acc.account_holder})
                                    </option>
                                  ))}
                                </select>
                                <button
                                  type="button"
                                  disabled={busyAction || !swapAccountId}
                                  onClick={() =>
                                    runAction(
                                      `/api/tx/${tx.tx_code}/payout-account`,
                                      { payoutAccountId: swapAccountId },
                                      "PATCH"
                                    )
                                  }
                                  className="inline-flex h-9 w-full items-center justify-center rounded-lg bg-primary text-[12px] font-semibold text-primary-foreground hover:bg-primary-strong disabled:opacity-50"
                                >
                                  Ganti Rekening Tujuan Pencairan
                                </button>
                              </div>
                            ) : (
                              <Link href="/settings/payout" className="inline-block font-semibold underline underline-offset-2">
                                Tambah rekening baru di Pengaturan Rekening
                              </Link>
                            )
                          )}
                        </div>
                      )}
                    </div>
                    <Link
                      href="/dashboard"
                      className="mt-3 inline-flex h-11 w-full items-center justify-center gap-1.5 rounded-xl border border-border-strong bg-card text-[13.5px] font-semibold text-foreground transition-colors hover:bg-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                    >
                      Lihat di Dasbor
                      <ArrowRight className="size-4" aria-hidden />
                    </Link>
                  </>
                )}

                {(tx.status === "REFUNDED" || tx.status === "CANCELLED") && (
                  <>
                    <div className="rounded-xl border border-border bg-surface p-4">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-[13.5px] font-semibold text-foreground">
                          {tx.status === "REFUNDED" ? "Dana dikembalikan ke pembeli" : "Room dibatalkan"}
                        </p>
                        {tx.status === "REFUNDED" && <PayoutBadge status={tx.payout_status} />}
                      </div>
                      <p className="mt-1 text-[12.5px] leading-relaxed text-muted-foreground">
                        {tx.status === "REFUNDED"
                          ? "Sengketa diputus untuk pembeli. Dana escrow dikembalikan penuh."
                          : "Room dibatalkan sebelum ada pembayaran terverifikasi."}
                      </p>
                      {tx.status === "REFUNDED" && tx.payout_status === "FAILED" && viewerRole === "BUYER" && (
                        <p className="mt-2.5 rounded-lg border border-warning/25 bg-warning-soft px-3 py-2 text-[12px] leading-relaxed text-warning-strong">
                          Refund tertunda karena rekening penerima belum tersedia/gagal.{" "}
                          <Link href="/settings/payout" className="font-semibold underline underline-offset-2">
                            Tambahkan rekening di sini
                          </Link>{" "}
                          lalu kabari admin.
                        </p>
                      )}
                    </div>
                    <Link
                      href="/dashboard"
                      className="mt-3 inline-flex h-11 w-full items-center justify-center gap-1.5 rounded-xl border border-border-strong bg-card text-[13.5px] font-semibold text-foreground transition-colors hover:bg-surface"
                    >
                      Kembali ke Dasbor
                    </Link>
                  </>
                )}

                {canDispute && (
                  <div className="mt-4">
                    {!showDisputeForm ? (
                      <button
                        type="button"
                        onClick={() => setShowDisputeForm(true)}
                        className="mx-auto flex items-center gap-1.5 rounded-md px-2 py-1 text-[12.5px] font-medium text-muted-foreground underline-offset-4 transition-colors hover:text-danger-strong hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                      >
                        <Flag className="size-3.5" aria-hidden />
                        Ada masalah? Ajukan komplain
                      </button>
                    ) : (
                      <div className="space-y-2.5 rounded-xl border border-danger/20 bg-danger-soft/50 p-3.5">
                        <label htmlFor="dispute-reason" className="flex items-center gap-1.5 text-[12.5px] font-semibold text-danger-strong">
                          <AlertTriangle className="size-3.5" aria-hidden />
                          Jelaskan masalah (min. 10 karakter)
                        </label>
                        <textarea
                          id="dispute-reason"
                          rows={3}
                          minLength={10}
                          value={disputeReason}
                          onChange={(event) => setDisputeReason(event.target.value)}
                          placeholder="Sertakan detail kejadian, kronologi, dan bukti yang sudah diunggah…"
                          className="w-full resize-y rounded-lg border border-border bg-card px-3 py-2 text-[13px] text-foreground outline-none transition-colors placeholder:text-subtle-foreground focus:border-primary focus:ring-4 focus:ring-primary/10"
                        />
                        <div className="flex gap-2">
                          <button
                            type="button"
                            disabled={busyAction || disputeReason.trim().length < 10}
                            onClick={() => runAction(`/api/tx/${tx.tx_code}/dispute`, { reason: disputeReason.trim() })}
                            className="inline-flex h-10 flex-1 items-center justify-center rounded-xl bg-danger text-[13px] font-semibold text-white transition-colors hover:bg-danger-strong disabled:pointer-events-none disabled:opacity-50"
                          >
                            Kirim komplain
                          </button>
                          <button
                            type="button"
                            onClick={() => setShowDisputeForm(false)}
                            className="inline-flex h-10 items-center rounded-xl border border-border-strong bg-card px-3.5 text-[13px] font-medium text-foreground transition-colors hover:bg-surface"
                          >
                            Batal
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="mt-5 flex items-center justify-between gap-2 border-t border-border pt-4 font-mono text-[10.5px] uppercase tracking-[0.1em] text-subtle-foreground">
                <span>Peran kamu · {roleLabel(viewerRole)}</span>
                <span>{formatDateTimeLabel(tx.created_at)}</span>
              </div>
            </section>

            {tx.status === "DISPUTED" && (
              <div className="mt-4 flex items-start gap-2.5 rounded-2xl border border-danger/20 bg-danger-soft px-4 py-3.5 text-[12.5px] leading-relaxed text-danger-strong">
                <ShieldAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
                <span>Mediasi admin berjalan. Seluruh bukti di log deal dapat dibaca admin untuk memutuskan.</span>
              </div>
            )}
          </aside>
        </div>
      </div>

      {lightboxSrc && (
        <Lightbox
          src={lightboxSrc}
          alt="Lampiran bukti"
          caption="Lampiran bukti · tercatat permanen di log deal"
          onClose={() => setLightboxSrc(null)}
        />
      )}
    </div>
  );
}
