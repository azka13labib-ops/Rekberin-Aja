import { NextRequest } from "next/server";
import { getAuthenticatedUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { err, ok, zodErr } from "@/lib/api-response";
import { checkRateLimit } from "@/lib/rate-limit";
import { processDisbursementAndRecord } from "@/lib/payout";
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

    await processDisbursementAndRecord({
      transactionId: tx.id as string,
      txCode: tx.tx_code as string,
      payoutReferenceId: payoutRef,
      amount: Number(tx.seller_net),
      payoutAccountId: tx.seller_payout_account_id as string,
    });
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

    await admin
      .from("transactions")
      .update({ payout_status: "SUCCEEDED", updated_at: nowIso })
      .eq("id", tx.id);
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

  return ok({
    disputeId: dispute.id,
    decision: input.decision,
    tx_code: tx.tx_code,
  });
}
