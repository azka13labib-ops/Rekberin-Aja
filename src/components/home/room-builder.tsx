"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { QRCodeSVG } from "qrcode.react";
import {
  AlertCircle,
  ArrowRight,
  Check,
  MessageCircle,
  RotateCcw,
  ShieldCheck,
  TimerReset,
  Wallet,
  Zap,
} from "lucide-react";
import { CopyButton } from "@/components/copy-button";
import { calculateEscrowBreakdown } from "@/lib/fee-calculator";
import { formatInputNumber, formatRupiah, parseDigits } from "@/lib/format";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";
import { MAX_ITEM_AMOUNT, MIN_ITEM_AMOUNT, type FeeBearer, type PayoutAccount, type PayoutMode } from "@/types/escrow";

const QUICK_AMOUNTS = [100_000, 250_000, 500_000, 1_000_000];

const BEARER_OPTIONS: { value: FeeBearer; label: string }[] = [
  { value: "BUYER", label: "Pembeli" },
  { value: "SPLIT", label: "Split 50:50" },
  { value: "SELLER", label: "Penjual" },
];

function Segmented<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className="grid gap-1 rounded-xl border border-border bg-surface p-1"
      style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}
    >
      {options.map((option) => {
        const active = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(option.value)}
            className={cn(
              "h-9 rounded-lg px-1 text-[12.5px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary sm:text-[13px]",
              active
                ? "bg-card text-foreground shadow-[0_1px_2px_rgba(11,19,38,0.08)] ring-1 ring-border"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

export function RoomBuilder() {
  const router = useRouter();
  const [builderMode, setBuilderMode] = useState<"CREATE" | "JOIN">("CREATE");
  const [joinCodeInput, setJoinCodeInput] = useState("");
  const [nominalText, setNominalText] = useState("250.000");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [feeBearer, setFeeBearer] = useState<FeeBearer>("BUYER");
  const [payoutMode, setPayoutMode] = useState<PayoutMode>("INSTANT_ON_DONE");
  const [holdHours, setHoldHours] = useState<6 | 12 | 24>(12);
  const [accounts, setAccounts] = useState<PayoutAccount[]>([]);
  const [selectedAccountId, setSelectedAccountId] = useState("");
  const [isLoggedIn, setIsLoggedIn] = useState<boolean | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [createdCode, setCreatedCode] = useState<string | null>(null);

  useEffect(() => {
    let supabase: ReturnType<typeof createClient>;
    try {
      supabase = createClient();
    } catch {
      setIsLoggedIn(false);
      return;
    }
    supabase.auth
      .getUser()
      .then(async ({ data }) => {
        if (!data.user) {
          setIsLoggedIn(false);
          return;
        }
        setIsLoggedIn(true);
        const res = await fetch("/api/payout-accounts");
        if (!res.ok) return;
        const json = (await res.json()) as { ok: boolean; data?: { accounts: PayoutAccount[] } };
        const list = json.data?.accounts ?? [];
        setAccounts(list);
        const preferred = list.find((account) => account.is_default) ?? list[0];
        if (preferred) setSelectedAccountId(preferred.id);
      })
      .catch(() => setIsLoggedIn(false));
  }, []);

  const nominal = parseDigits(nominalText);
  const breakdown = useMemo(() => {
    try {
      return { data: calculateEscrowBreakdown(nominal, feeBearer), error: null as string | null };
    } catch (error) {
      return {
        data: null,
        error:
          error instanceof Error
            ? error.message.replace("VALIDATION_ERROR: ", "")
            : "Nominal transaksi tidak valid.",
      };
    }
  }, [nominal, feeBearer]);

  const valid = nominal >= MIN_ITEM_AMOUNT && nominal <= MAX_ITEM_AMOUNT && title.trim().length >= 3;

  const link = createdCode ? `${typeof window === "undefined" ? "" : window.location.origin}/tx/${createdCode}` : "";
  const shareMessage =
    createdCode && breakdown.data
      ? `Rekber Rekberin · ${createdCode}\n${title.trim()}\nTotal bayar: ${formatRupiah(breakdown.data.buyerTotal)}\nBayar aman via QRIS/VA: ${link}`
      : "";

  const feeDetail =
    feeBearer === "SPLIT"
      ? "Dibagi rata 50:50"
      : feeBearer === "BUYER"
        ? "Ditanggung pembeli"
        : "Ditanggung penjual";

  async function handleCreate(event: React.FormEvent) {
    event.preventDefault();
    setErrorMsg(null);

    if (isLoggedIn === false) {
      window.location.href = "/auth?next=/";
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
          itemAmount: nominal,
          feeBearer,
          payoutMode,
          holdHours: payoutMode === "INSTANT_ON_DONE" ? 0 : holdHours,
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
      setCreatedCode(json.data.tx_code);
    } catch {
      setErrorMsg("Terjadi kesalahan jaringan. Coba lagi.");
    } finally {
      setSubmitting(false);
    }
  }

  function handleReset() {
    setCreatedCode(null);
    setTitle("");
    setDescription("");
    setErrorMsg(null);
  }

  function handleJoinSubmit(event: React.FormEvent) {
    event.preventDefault();
    setErrorMsg(null);
    const cleaned = joinCodeInput
      .trim()
      .replace(/^.*\/tx\//i, "")
      .replace(/[^a-zA-Z0-9-]/g, "")
      .toUpperCase();
    if (!cleaned || cleaned.length < 4) {
      setErrorMsg("Masukkan kode room yang valid (contoh: RF-8X92KP).");
      return;
    }
    router.push(`/tx/${cleaned}`);
  }

  if (createdCode) {
    return (
      <div
        id="builder"
        className="scroll-mt-24 rounded-3xl border border-border bg-card p-5 shadow-[0_1px_2px_rgba(11,19,38,0.04),0_24px_48px_-32px_rgba(11,19,38,0.22)] sm:p-7"
      >
        <div className="animate-rise">
          <div className="flex items-center gap-3">
            <span className="grid size-9 shrink-0 place-items-center rounded-full bg-success-soft text-success-strong">
              <Check className="size-4" strokeWidth={2.5} aria-hidden />
            </span>
            <div>
              <p className="text-[15px] font-semibold leading-tight text-foreground">Link rekber berhasil dibuat</p>
              <p className="text-[13px] text-muted-foreground">Bagikan ke pembeli — room langsung aktif.</p>
            </div>
          </div>

          <div className="relative mt-5 rounded-2xl border border-border bg-card">
            <div className="p-4 sm:p-5">
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0 flex-1">
                  <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-subtle-foreground">Kode room</p>
                  <p className="mt-1.5 font-mono text-[26px] font-semibold leading-none tracking-[0.02em] text-foreground sm:text-[30px]">
                    {createdCode}
                  </p>
                  <div className="mt-3.5 flex items-center gap-1.5 rounded-lg bg-surface py-1 pl-3 pr-1.5">
                    <span className="min-w-0 flex-1 truncate font-mono text-[11.5px] text-muted-foreground">
                      /tx/{createdCode}
                    </span>
                    <CopyButton value={link} iconOnly label="Salin link" className="size-7 w-7 rounded-md border-0 bg-card" />
                  </div>
                </div>
                <div className="shrink-0 rounded-xl border border-border bg-card p-2">
                  <QRCodeSVG value={link || "https://rekberin.id"} size={88} fgColor="#0b1326" bgColor="#ffffff" level="M" marginSize={0} />
                  <p className="mt-1.5 text-center font-mono text-[8.5px] uppercase tracking-[0.1em] text-subtle-foreground">
                    Scan untuk buka
                  </p>
                </div>
              </div>

              <div className="relative my-4 border-t border-dashed border-border-strong">
                <span
                  aria-hidden
                  className="absolute -left-[26px] top-1/2 size-5 -translate-y-1/2 rounded-full border border-border bg-background sm:-left-[30px]"
                />
                <span
                  aria-hidden
                  className="absolute -right-[26px] top-1/2 size-5 -translate-y-1/2 rounded-full border border-border bg-background sm:-right-[30px]"
                />
              </div>

              <p className="min-w-0 text-[13.5px] font-semibold text-foreground">{title.trim()}</p>

              {breakdown.data && (
                <dl className="mt-3 grid grid-cols-2 gap-3">
                  <div className="rounded-xl bg-surface px-3 py-2.5">
                    <dt className="text-[11px] text-muted-foreground">Total bayar pembeli</dt>
                    <dd className="mt-0.5 font-mono text-[17px] font-semibold tabular-nums tracking-tight text-foreground">
                      {formatRupiah(breakdown.data.buyerTotal)}
                    </dd>
                  </div>
                  <div className="rounded-xl bg-surface px-3 py-2.5">
                    <dt className="text-[11px] text-muted-foreground">Diterima penjual</dt>
                    <dd className="mt-0.5 font-mono text-[17px] font-semibold tabular-nums tracking-tight text-success-strong">
                      {formatRupiah(breakdown.data.sellerNet)}
                    </dd>
                  </div>
                </dl>
              )}

              <div className="mt-4 grid grid-cols-3 gap-1.5">
                <CopyButton value={link} label="Salin Link" className="h-9 w-full text-[12px]" />
                <a
                  href={`https://wa.me/?text=${encodeURIComponent(shareMessage)}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-border bg-card px-1 text-[12px] font-medium text-foreground transition-colors hover:border-border-strong hover:bg-surface"
                >
                  <MessageCircle className="size-3.5" aria-hidden />
                  WhatsApp
                </a>
                <CopyButton
                  value={shareMessage}
                  label="Discord"
                  copiedLabel="Tersalin"
                  ariaLabel="Salin pesan untuk Discord"
                  className="h-9 w-full text-[12px]"
                />
              </div>
            </div>
          </div>

          <Link
            href={`/tx/${createdCode}`}
            className="group mt-4 inline-flex h-13 w-full items-center justify-center gap-2 rounded-xl bg-primary px-5 text-[15px] font-semibold text-primary-foreground transition-colors hover:bg-primary-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary active:translate-y-px"
          >
            Masuk ke Deal Room
            <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" aria-hidden />
          </Link>
          <button
            type="button"
            onClick={handleReset}
            className="mx-auto mt-3 flex items-center gap-1.5 rounded-md px-2 py-1 text-[13px] font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            <RotateCcw className="size-3.5" aria-hidden />
            Buat room lain
          </button>
        </div>
      </div>
    );
  }

  if (builderMode === "JOIN") {
    return (
      <form
        id="builder"
        aria-label="Gabung room rekber"
        onSubmit={handleJoinSubmit}
        noValidate
        className="scroll-mt-24 rounded-3xl border border-border bg-card p-5 shadow-[0_1px_2px_rgba(11,19,38,0.04),0_24px_48px_-32px_rgba(11,19,38,0.22)] sm:p-7"
      >
        <Segmented
          label="Mode beranda"
          options={[
            { value: "CREATE", label: "Buat Room (Penjual)" },
            { value: "JOIN", label: "Gabung Room (Pembeli)" },
          ]}
          value={builderMode}
          onChange={(val) => {
            setBuilderMode(val);
            setErrorMsg(null);
          }}
        />

        <div className="mt-5">
          <h2 className="text-[16px] font-semibold tracking-tight text-foreground">
            Masuk ke room penjual
          </h2>
          <p className="mt-1 text-[13px] leading-relaxed text-muted-foreground">
            Tempel link room atau ketik kode transaksi yang dikirim penjual untuk mengecek rincian escrow.
          </p>
        </div>

        <div className="mt-5">
          <label htmlFor="join-code" className="text-[13px] font-medium text-foreground">
            Kode room / link transaksi
          </label>
          <input
            id="join-code"
            type="text"
            value={joinCodeInput}
            onChange={(event) => setJoinCodeInput(event.target.value)}
            placeholder="RF-8X92KP atau https://.../tx/RF-8X92KP"
            className="mt-2 h-12 w-full rounded-xl border border-border bg-card px-4 font-mono text-[14px] text-foreground outline-none transition-colors placeholder:text-subtle-foreground focus:border-primary focus:ring-4 focus:ring-primary/10"
          />
        </div>

        {errorMsg && (
          <div
            className="mt-3 flex items-start gap-2 rounded-xl border border-danger/25 bg-danger-soft px-3.5 py-2.5 text-[12.5px] text-danger-strong"
            role="alert"
          >
            <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden />
            <span>{errorMsg}</span>
          </div>
        )}

        <button
          type="submit"
          className="group mt-5 inline-flex h-13 w-full items-center justify-center gap-2 rounded-xl bg-primary px-5 text-[15px] font-semibold text-primary-foreground transition-colors hover:bg-primary-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary active:translate-y-px"
        >
          Buka Deal Room
          <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" aria-hidden />
        </button>

        <p className="mt-3 flex items-center justify-center gap-1.5 text-center text-[12px] text-muted-foreground">
          <ShieldCheck className="size-3.5 shrink-0 text-success" aria-hidden />
          Pastikan nominal &amp; barang sesuai sebelum membayar.
        </p>
      </form>
    );
  }

  return (
    <form
      id="builder"
      aria-label="Buat room rekber"
      onSubmit={handleCreate}
      noValidate
      className="scroll-mt-24 rounded-3xl border border-border bg-card p-5 shadow-[0_1px_2px_rgba(11,19,38,0.04),0_24px_48px_-32px_rgba(11,19,38,0.22)] sm:p-7"
    >
      <div className="mb-5">
        <Segmented
          label="Mode beranda"
          options={[
            { value: "CREATE", label: "Buat Room (Penjual)" },
            { value: "JOIN", label: "Gabung Room (Pembeli)" },
          ]}
          value={builderMode}
          onChange={(val) => {
            setBuilderMode(val);
            setErrorMsg(null);
          }}
        />
      </div>

      <div className="flex items-center justify-between gap-3">
        <h2 className="font-mono text-[10.5px] font-medium uppercase tracking-[0.16em] text-muted-foreground">
          Buat room baru
        </h2>
        <span className="font-mono text-[10.5px] uppercase tracking-[0.1em] text-subtle-foreground">± 30 detik</span>
      </div>

      <div className="mt-5">
        <div className="flex items-baseline justify-between gap-3">
          <label htmlFor="nominal" className="text-[13px] font-medium text-foreground">
            Nominal transaksi
          </label>
          <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-subtle-foreground">
            Min. Rp 50.000
          </span>
        </div>
        <div className="mt-2 flex items-center gap-2 rounded-2xl border border-border bg-surface px-4 py-3 transition-colors focus-within:border-primary focus-within:bg-card focus-within:ring-4 focus-within:ring-primary/10">
          <span className="font-mono text-lg font-medium text-muted-foreground sm:text-xl" aria-hidden>
            Rp
          </span>
          <input
            id="nominal"
            name="nominal"
            inputMode="numeric"
            autoComplete="off"
            value={nominalText}
            onChange={(event) => setNominalText(formatInputNumber(event.target.value))}
            placeholder="0"
            aria-describedby="nominal-hint"
            className="w-full min-w-0 bg-transparent font-mono text-[28px] font-semibold leading-none tracking-[-0.03em] tabular-nums text-foreground outline-none placeholder:text-subtle-foreground/50 sm:text-[34px]"
          />
        </div>
        <div className="mt-2.5 flex flex-wrap gap-1.5" id="nominal-hint">
          {QUICK_AMOUNTS.map((amount) => {
            const active = nominal === amount;
            return (
              <button
                key={amount}
                type="button"
                onClick={() => setNominalText(formatInputNumber(String(amount)))}
                aria-pressed={active}
                className={cn(
                  "h-8 rounded-full border px-3.5 font-mono text-[11.5px] font-medium tabular-nums transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary",
                  active
                    ? "border-primary/30 bg-primary-soft text-primary-strong"
                    : "border-border bg-card text-muted-foreground hover:border-border-strong hover:text-foreground"
                )}
              >
                {amount >= 1_000_000 ? `${amount / 1_000_000}jt` : `${amount / 1_000}rb`}
              </button>
            );
          })}
        </div>
      </div>

      <div className="mt-5">
        <label htmlFor="judul" className="text-[13px] font-medium text-foreground">
          Nama barang / akun
        </label>
        <input
          id="judul"
          name="judul"
          type="text"
          maxLength={120}
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          placeholder="Contoh: Akun Roblox Blox Fruits Max Level"
          className="mt-2 h-12 w-full rounded-xl border border-border bg-card px-4 text-[15px] text-foreground outline-none transition-colors placeholder:text-subtle-foreground focus:border-primary focus:ring-4 focus:ring-primary/10"
        />
      </div>

      <div className="mt-5">
        <label htmlFor="deskripsi" className="text-[13px] font-medium text-foreground">
          Catatan / spesifikasi <span className="font-normal text-subtle-foreground">(opsional)</span>
        </label>
        <textarea
          id="deskripsi"
          name="deskripsi"
          rows={2}
          maxLength={1000}
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          placeholder="Contoh: Email polos, unbind all device, siap ganti password"
          className="mt-2 w-full resize-y rounded-xl border border-border bg-card px-4 py-3 text-[14px] leading-relaxed text-foreground outline-none transition-colors placeholder:text-subtle-foreground focus:border-primary focus:ring-4 focus:ring-primary/10"
        />
      </div>

      <div className="mt-5">
        <p className="text-[13px] font-medium text-foreground">Biaya admin ditanggung</p>
        <div className="mt-2">
          <Segmented label="Biaya admin ditanggung" options={BEARER_OPTIONS} value={feeBearer} onChange={setFeeBearer} />
        </div>
      </div>

      <div className="mt-5">
        <p className="text-[13px] font-medium text-foreground">Pencairan dana</p>
        <div role="radiogroup" aria-label="Pencairan dana" className="mt-2 grid grid-cols-2 gap-2">
          {(["INSTANT_ON_DONE", "HOLD_GARANSI"] as PayoutMode[]).map((mode) => {
            const active = payoutMode === mode;
            return (
              <button
                key={mode}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => setPayoutMode(mode)}
                className={cn(
                  "rounded-xl border px-3 py-2.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary",
                  active ? "border-primary bg-primary-soft" : "border-border bg-card hover:border-border-strong"
                )}
              >
                <span className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 text-[12.5px] font-semibold text-foreground sm:text-[13px]">
                    {mode === "INSTANT_ON_DONE" ? (
                      <Zap className={cn("size-3.5", active ? "text-primary-strong" : "text-muted-foreground")} aria-hidden />
                    ) : (
                      <TimerReset className={cn("size-3.5", active ? "text-primary-strong" : "text-muted-foreground")} aria-hidden />
                    )}
                    {mode === "INSTANT_ON_DONE" ? "Instan setelah Done" : "Hold Garansi"}
                  </span>
                  <span
                    className={cn(
                      "grid size-4 shrink-0 place-items-center rounded-full border",
                      active ? "border-primary bg-primary text-primary-foreground" : "border-border-strong bg-card"
                    )}
                    aria-hidden
                  >
                    {active && <Check className="size-2.5" strokeWidth={3.2} />}
                  </span>
                </span>
                <span className="mt-1 block text-[11.5px] leading-snug text-muted-foreground">
                  {mode === "INSTANT_ON_DONE"
                    ? "Cair begitu pembeli menekan Done."
                    : "Cair otomatis setelah masa garansi tanpa komplain."}
                </span>
              </button>
            );
          })}
        </div>

        {payoutMode === "HOLD_GARANSI" && (
          <div className="mt-2">
            <Segmented
              label="Durasi hold garansi"
              options={[
                { value: "6", label: "6 jam" },
                { value: "12", label: "12 jam" },
                { value: "24", label: "24 jam" },
              ]}
              value={String(holdHours)}
              onChange={(value) => setHoldHours(Number(value) as 6 | 12 | 24)}
            />
          </div>
        )}
      </div>

      {isLoggedIn && (
        <div className="mt-5">
          <div className="flex items-center justify-between gap-3">
            <label htmlFor="rekening" className="text-[13px] font-medium text-foreground">
              Rekening pencairan
            </label>
            <Link
              href="/settings/payout"
              className="text-[12px] font-medium text-primary-strong underline-offset-4 hover:underline"
            >
              Kelola rekening
            </Link>
          </div>
          {accounts.length > 0 ? (
            <select
              id="rekening"
              value={selectedAccountId}
              onChange={(event) => setSelectedAccountId(event.target.value)}
              className="mt-2 h-11 w-full rounded-xl border border-border bg-card px-3 font-mono text-[12.5px] text-foreground outline-none transition-colors focus:border-primary focus:ring-4 focus:ring-primary/10"
            >
              {accounts.map((account) => (
                <option key={account.id} value={account.id}>
                  {account.bank_code} · {account.account_number} ({account.account_holder})
                </option>
              ))}
            </select>
          ) : (
            <div className="mt-2 flex items-start gap-2 rounded-xl border border-warning/25 bg-warning-soft px-3.5 py-3 text-[12.5px] text-warning-strong">
              <Wallet className="mt-0.5 size-4 shrink-0" aria-hidden />
              <span>
                Belum ada rekening pencairan.{" "}
                <Link href="/settings/payout" className="font-semibold underline underline-offset-2">
                  Tambah sekarang
                </Link>
              </span>
            </div>
          )}
        </div>
      )}

      <div className="mt-5 rounded-2xl border border-border bg-surface p-4 sm:p-5">
        {breakdown.data ? (
          <>
            <dl className="space-y-2.5 text-[13.5px]">
              <div className="flex items-baseline justify-between gap-3">
                <dt className="text-muted-foreground">Harga barang</dt>
                <dd className="font-mono font-medium tabular-nums text-foreground">
                  {formatRupiah(breakdown.data.itemAmount)}
                </dd>
              </div>
              <div className="flex items-baseline justify-between gap-3">
                <dt className="min-w-0 text-muted-foreground">
                  Biaya admin
                  <span className="mt-0.5 block text-[11px] text-subtle-foreground">{feeDetail}</span>
                </dt>
                <dd className="font-mono font-medium tabular-nums text-foreground">
                  {formatRupiah(breakdown.data.adminFee)}
                </dd>
              </div>
            </dl>
            <div className="my-3.5 border-t border-dashed border-border-strong" aria-hidden />
            <dl className="space-y-2.5">
              <div className="flex items-baseline justify-between gap-3">
                <dt className="text-[13.5px] font-semibold text-foreground">Total bayar pembeli</dt>
                <dd className="font-mono text-[21px] font-semibold leading-none tracking-tight tabular-nums text-foreground sm:text-[23px]">
                  {formatRupiah(breakdown.data.buyerTotal)}
                </dd>
              </div>
              <div className="flex items-baseline justify-between gap-3">
                <dt className="text-[12.5px] text-muted-foreground">Diterima penjual</dt>
                <dd className="font-mono text-[15px] font-semibold tabular-nums text-success-strong">
                  {formatRupiah(breakdown.data.sellerNet)}
                </dd>
              </div>
            </dl>
            {!breakdown.data.allowVirtualAccount && (
              <p className="mt-3 font-mono text-[10.5px] uppercase tracking-[0.1em] text-warning-strong">
                Tagihan ≤ Rp 100.000 · QRIS only
              </p>
            )}
            <p className="sr-only" aria-live="polite">
              Total bayar pembeli {formatRupiah(breakdown.data.buyerTotal)}, diterima penjual{" "}
              {formatRupiah(breakdown.data.sellerNet)}.
            </p>
          </>
        ) : (
          <p className="text-[13px] text-muted-foreground" role="status">
            {breakdown.error ?? "Masukkan nominal untuk melihat rincian biaya."}
          </p>
        )}
      </div>

      {errorMsg && (
        <div
          className="mt-3 flex items-start gap-2 rounded-xl border border-danger/25 bg-danger-soft px-3.5 py-2.5 text-[12.5px] text-danger-strong"
          role="alert"
        >
          <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden />
          <span>{errorMsg}</span>
        </div>
      )}

      {isLoggedIn === null ? (
        <div className="mt-4 h-13 w-full animate-pulse rounded-xl bg-surface-strong" />
      ) : (
        <button
          type="submit"
          disabled={submitting || (isLoggedIn && !valid)}
          className="group mt-4 inline-flex h-13 w-full items-center justify-center gap-2 rounded-xl bg-primary px-5 text-[15px] font-semibold text-primary-foreground transition-colors hover:bg-primary-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary active:translate-y-px disabled:pointer-events-none disabled:bg-surface-strong disabled:text-subtle-foreground"
        >
          {isLoggedIn === false ? (
            <>
              Masuk untuk Membuat Room
              <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" aria-hidden />
            </>
          ) : submitting ? (
            "Membuat room…"
          ) : (
            <>
              Buat Link Rekber
              <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" aria-hidden />
            </>
          )}
        </button>
      )}
      <p className="mt-3 flex items-center justify-center gap-1.5 text-center text-[12px] text-muted-foreground">
        <ShieldCheck className="size-3.5 shrink-0 text-success" aria-hidden />
        Dana hanya diteruskan setelah pembeli menekan Done.
      </p>
    </form>
  );
}
