import { createAdminClient } from "@/lib/supabase/admin";
import { executeDisbursement } from "@/lib/payment-gateway";
import { sendAdminAlert } from "@/lib/alerts";
import { isBlacklisted } from "@/lib/tx-code";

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
        payout_error: "Rekening tujuan pencairan tidak ditemukan",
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

  // Cek ulang Blacklist tepat sebelum uang keluar (cegah rekening yang diblacklist di tengah transaksi)
  const bl = await isBlacklisted(admin, [
    { type: "BANK_ACCOUNT", value: account.account_number as string },
  ]);
  if (bl.blocked) {
    const errMsg = `BLACKLISTED_ACCOUNT: Pencairan diblokir otomatis (${bl.reason})`;
    await admin
      .from("transactions")
      .update({
        payout_status: "FAILED",
        payout_error: errMsg,
        updated_at: new Date().toISOString(),
      })
      .eq("id", params.transactionId);

    await sendAdminAlert({
      level: "CRITICAL",
      title: `Pencairan Diblokir Blacklist (${params.txCode})`,
      message: errMsg,
      metadata: {
        txCode: params.txCode,
        bankCode: account.bank_code,
        accountNumber: account.account_number,
      },
    });

    return { success: false, errorMessage: errMsg };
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
