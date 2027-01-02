import { NextRequest } from "next/server";
import { getAuthenticatedUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { err, ok, zodErr } from "@/lib/api-response";
import { checkRateLimit } from "@/lib/rate-limit";
import { processDisbursementAndRecord } from "@/lib/payout";
import { sendAdminAlert } from "@/lib/alerts";
import { notifyUsers } from "@/lib/notifications";
import { normalizeIdentifier } from "@/lib/tx-code";
import { ResolveDisputeSchema } from "@/types/escrow";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await getAuthenticatedUser();
  if (!auth) {
    return err("UNAUTHORIZED", "Silakan login terlebih dahulu", 401);
  }
  if (auth.role !== "ADMIN") {
    return err(
      "FORBIDDEN",
      "Akses ditolak: hanya Admin yang dapat memutus sengketa",
      403
    );
  }

  const rl = await checkRateLimit(`admin:resolve:${auth.userId}`, 30, 60);
  if (!rl.success) {
    return err("RATE_LIMITED", "Terlalu banyak permintaan", 429);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return err("VALIDATION_ERROR", "Body JSON tidak valid", 400);
  }

  const parsed = ResolveDisputeSchema.safeParse(body);
  if (!parsed.success) {
    return zodErr(parsed.error);
  }

  const { id } = await context.params;
  const admin = createAdminClient();

  const { data: dispute, error: disputeErr } = await admin
    .from("disputes")
    .select("*")
    .eq("id", id)
    .single();

  if (disputeErr || !dispute) {
    return err("NOT_FOUND", "Data sengketa tidak ditemukan", 404);
  }

  if (dispute.status !== "OPEN") {
    return err("INVALID_STATE", "Sengketa ini sudah diputus sebelumnya", 409);
  }

  const { data: tx } = await admin
    .from("transactions")
    .select("*")
    .eq("id", dispute.transaction_id)
    .single();

  if (!tx) {
    return err("NOT_FOUND", "Transaksi terkait tidak ditemukan", 404);
  }

  const input = parsed.data;
  const nowIso = new Date().toISOString();
  let payoutStatus: "SUCCEEDED" | "FAILED" = "SUCCEEDED";

  if (input.decision === "RESOLVED_RELEASE") {
    const payoutRef = `PAYOUT-ADMIN-${tx.tx_code}-${Date.now()}`;
    const { error: rpcErr } = await admin.rpc("complete_transaction_with_lock", {
      p_tx_id: tx.id,
      p_payout_ref: payoutRef,
      p_actor_note: `Putusan Admin (Force Release): ${input.adminNotes}`,
    });

    if (rpcErr) {
      return err("INVALID_STATE", `Gagal release dana: ${rpcErr.message}`, 409);
    }

    await admin
      .from("disputes")
      .update({
        status: "RESOLVED_RELEASE",
        admin_notes: input.adminNotes,
        resolved_by: auth.userId,
        resolved_at: nowIso,
        updated_at: nowIso,
      })
      .eq("id", dispute.id);

    const payoutRes = await processDisbursementAndRecord({
      transactionId: tx.id as string,
      txCode: tx.tx_code as string,
      payoutReferenceId: payoutRef,
      amount: Number(tx.seller_net),
      payoutAccountId: tx.seller_payout_account_id as string,
    });
    payoutStatus = payoutRes.success ? "SUCCEEDED" : "FAILED";
  } else {
    const refundRef = `REFUND-ADMIN-${tx.tx_code}-${Date.now()}`;
    const { error: rpcErr } = await admin.rpc("refund_transaction_with_lock", {
      p_tx_id: tx.id,
      p_refund_ref: refundRef,
      p_actor_note: `Putusan Admin (Force Refund): ${input.adminNotes}`,
    });

    if (rpcErr) {
      return err("INVALID_STATE", `Gagal refund dana: ${rpcErr.message}`, 409);
    }

    await admin
      .from("disputes")
      .update({
        status: "RESOLVED_REFUND",
        admin_notes: input.adminNotes,
        resolved_by: auth.userId,
        resolved_at: nowIso,
        updated_at: nowIso,
      })
      .eq("id", dispute.id);

    // Cari rekening refund pembeli: dari buyer_refund_account_id atau rekening default buyer
    let buyerRefundAccId = tx.buyer_refund_account_id as string | null;
    if (!buyerRefundAccId && tx.buyer_id) {
      const { data: buyerAcc } = await admin
        .from("payout_accounts")
        .select("id")
        .eq("user_id", tx.buyer_id)
        .order("is_default", { ascending: false })
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      buyerRefundAccId = (buyerAcc?.id as string | undefined) ?? null;
      if (buyerRefundAccId) {
        await admin
          .from("transactions")
          .update({ buyer_refund_account_id: buyerRefundAccId })
          .eq("id", tx.id);
      }
    }

    if (buyerRefundAccId) {
      const refundRes = await processDisbursementAndRecord({
        transactionId: tx.id as string,
        txCode: tx.tx_code as string,
        payoutReferenceId: refundRef,
        amount: Number(tx.buyer_total),
        payoutAccountId: buyerRefundAccId,
      });
      payoutStatus = refundRes.success ? "SUCCEEDED" : "FAILED";
    } else {
      payoutStatus = "FAILED";
      await admin
        .from("transactions")
        .update({
          payout_status: "FAILED",
          payout_error:
            "Pembeli belum menambahkan rekening refund di Pengaturan Rekening. Minta pembeli menambahkan rekening lalu klik Retry Disbursement.",
          updated_at: nowIso,
        })
        .eq("id", tx.id);

      await sendAdminAlert({
        level: "WARNING",
        title: `Refund Menunggu Rekening Pembeli (${tx.tx_code})`,
        message:
          "Putusan Force Refund tercatat, namun Pembeli belum mendaftarkan rekening pencairan.",
        metadata: { txCode: tx.tx_code, buyerId: tx.buyer_id },
      });
    }
  }

  // Opsional: masukkan ke blacklisted_accounts
  if (input.blacklistTarget) {
    const normalized = normalizeIdentifier(input.blacklistTarget.identifierValue);
    await admin.from("blacklisted_accounts").upsert(
      {
        identifier_type: input.blacklistTarget.identifierType,
        identifier_value: normalized,
        reason: input.blacklistTarget.reason,
        created_by: auth.userId,
      },
      { onConflict: "identifier_value" }
    );
  }

  const decisionLabel =
    input.decision === "RESOLVED_RELEASE"
      ? "Dana diteruskan ke Penjual"
      : "Dana dikembalikan penuh ke Pembeli";
  const partyTargets = [
    {
      userId: tx.seller_id as string,
      txCode: tx.tx_code as string,
      title: `Putusan Sengketa: ${decisionLabel}`,
      body: input.adminNotes,
    },
  ];
  if (tx.buyer_id) {
    partyTargets.push({
      userId: tx.buyer_id as string,
      txCode: tx.tx_code as string,
      title: `Putusan Sengketa: ${decisionLabel}`,
      body: input.adminNotes,
    });
  }
  await notifyUsers(partyTargets);

  return ok({
    disputeId: dispute.id,
    decision: input.decision,
    tx_code: tx.tx_code,
    payout_status: payoutStatus,
  });
}
