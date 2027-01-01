"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Plus, ExternalLink } from "lucide-react";
import { formatRupiah } from "@/lib/fee-calculator";
import { StatusBadge } from "@/components/status-badge";
import type { EscrowTransaction } from "@/types/escrow";

export default function DashboardPage() {
  const [transactions, setTransactions] = useState<EscrowTransaction[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/tx")
      .then((res) => res.json())
      .then((json: { ok: boolean; data?: { transactions: EscrowTransaction[] } }) => {
        if (json.ok && json.data) {
          setTransactions(json.data.transactions);
        }
      })
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold tracking-tight text-[#F4F4F5]">
            Dashboard Transaksi
          </h1>
          <p className="text-xs text-[#71717A]">
            Riwayat seluruh room escrow aktif & selesai
          </p>
        </div>

        <Link
          href="/"
          className="inline-flex items-center gap-1.5 rounded-md bg-[#F4F4F5] px-3 py-1.5 text-xs font-semibold text-[#0A0A0B] transition-colors hover:bg-white"
        >
          <Plus className="h-3.5 w-3.5" strokeWidth={1.5} />
          Buat Room Baru
        </Link>
      </div>

      <div className="overflow-hidden rounded-lg border border-[#222225] bg-[#111113]">
        {loading ? (
          <div className="space-y-2 p-4">
            <div className="h-12 animate-pulse rounded bg-[#18181B]" />
            <div className="h-12 animate-pulse rounded bg-[#18181B]" />
            <div className="h-12 animate-pulse rounded bg-[#18181B]" />
          </div>
        ) : transactions.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-3 py-12 text-center">
            <p className="text-xs text-[#71717A]">
              Belum ada transaksi escrow yang tercatat.
            </p>
            <Link
              href="/"
              className="rounded-md border border-[#34343A] bg-[#18181B] px-3 py-1.5 text-xs font-medium text-[#F4F4F5] hover:bg-[#222225]"
            >
              Buat Room Pertama
            </Link>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#222225] bg-[#0A0A0B] font-mono text-[11px] uppercase tracking-[0.08em] text-[#71717A]">
                <tr>
                  <th className="px-4 py-3 font-medium">Kode Room</th>
                  <th className="px-4 py-3 font-medium">Judul</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 text-right font-medium">Nominal</th>
                  <th className="px-4 py-3 text-right font-medium">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#222225]">
                {transactions.map((tx) => (
                  <tr
                    key={tx.id}
                    className="h-12 transition-colors hover:bg-[#141417]"
                  >
                    <td className="px-4 font-mono font-medium text-[#F4F4F5]">
                      {tx.tx_code}
                    </td>
                    <td className="max-w-[260px] truncate px-4 text-[#A1A1AA]">
                      {tx.title}
                    </td>
                    <td className="px-4">
                      <StatusBadge status={tx.status} />
                    </td>
                    <td className="px-4 text-right font-mono tabular-nums text-[#F4F4F5]">
                      {formatRupiah(Number(tx.buyer_total))}
                    </td>
                    <td className="px-4 text-right">
                      <Link
                        href={`/tx/${tx.tx_code}`}
                        className="inline-flex items-center gap-1 rounded-md border border-[#222225] bg-[#18181B] px-2.5 py-1 text-[11px] font-medium text-[#F4F4F5] hover:border-[#34343A]"
                      >
                        Buka
                        <ExternalLink className="h-3 w-3" strokeWidth={1.5} />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
