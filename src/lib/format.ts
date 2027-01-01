const idNumber = new Intl.NumberFormat("id-ID");

export function formatNumber(value: number): string {
  return idNumber.format(Math.round(value));
}

export function formatRupiah(value: number): string {
  return `Rp ${formatNumber(value)}`;
}

export function parseDigits(value: string): number {
  return Number(value.replace(/\D/g, "")) || 0;
}

export function formatInputNumber(value: string): string {
  const digits = value.replace(/\D/g, "").slice(0, 12);
  if (!digits) return "";
  return idNumber.format(Number(digits));
}

export function formatClock(totalSeconds: number, withHours = false): string {
  const safe = Math.max(0, totalSeconds);
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;
  const mm = String(minutes).padStart(2, "0");
  const ss = String(seconds).padStart(2, "0");
  if (withHours) return `${String(hours).padStart(2, "0")}:${mm}:${ss}`;
  return `${String(Math.floor(safe / 60)).padStart(2, "0")}:${ss}`;
}

export function formatTimeLabel(iso: string): string {
  return new Date(iso).toLocaleTimeString("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function formatDateTimeLabel(iso: string): string {
  return new Date(iso).toLocaleString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function maskAccountNumber(accountNumber: string): string {
  const digits = accountNumber.replace(/\D/g, "");
  if (digits.length <= 4) return digits;
  return `•• ${digits.slice(-4)}`;
}
