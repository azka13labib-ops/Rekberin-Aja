import { createAdminClient } from "@/lib/supabase/admin";
import { executeDisbursement } from "@/lib/payment-gateway";
import { sendAdminAlert } from "@/lib/alerts";

export async function processDisbursementAndRecord(params: {
  transactionId: string;
  txCode: string;
  payoutReferenceId: string;
  amount: number;
  payoutAccountId: string;
}) {
  const admin = createAdminClient();

  const { data: account } = await admin
    .from("payout_accounts")
    .select("bank_code, account_number, account_holder")
    .eq("id", params.payoutAccountId)
    .single();

  if (!account) {
    await admin
      .from("transactions")
      .update({
        payout_status: "FAILED",
        payout_error: "Payout account not found",
        updated_at: new Date().toISOString(),
      })
      .eq("id", params.transactionId);

    await sendAdminAlert({
      level: "CRITICAL",
      title: `Payout Gagal (${params.txCode})`,
      message: "Rekening tujuan pencairan tidak ditemukan.",
      metadata: { txCode: params.txCode, payoutReferenceId: params.payoutReferenceId },
    });

    return { success: false, errorMessage: "Rekening tujuan tidak ditemukan" };
  }

  const result = await executeDisbursement({
    payoutReferenceId: params.payoutReferenceId,
    amount: params.amount,
    bankCode: account.bank_code as string,
    accountNumber: account.account_number as string,
    accountHolder: account.account_holder as string,
    txCode: params.txCode,
  });

  if (result.success) {
    await admin
      .from("transactions")
      .update({
        payout_status: "SUCCEEDED",
        payout_error: null,
        updated_at: new Date().toISOString(),
      })
      .eq("id", params.transactionId);

    return { success: true, providerReferenceId: result.providerReferenceId };
  }

  await admin
    .from("transactions")
    .update({
      payout_status: "FAILED",
      payout_error: result.errorMessage ?? "Disbursement failed",
      updated_at: new Date().toISOString(),
    })
    .eq("id", params.transactionId);

  await sendAdminAlert({
    level: "CRITICAL",
    title: `Disbursement Gagal (${params.txCode})`,
    message: result.errorMessage ?? "Pencairan ke rekening tujuan gagal.",
    metadata: {
      txCode: params.txCode,
      payoutReferenceId: params.payoutReferenceId,
      bankCode: account.bank_code,
    },
  });

  return {
    success: false,
    errorMessage: result.errorMessage ?? "Disbursement failed",
  };
}
