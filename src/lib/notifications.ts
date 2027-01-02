import { createAdminClient } from "@/lib/supabase/admin";

export type RekberinEmailStatus =
  | "JOINED"
  | "FUNDED"
  | "DELIVERED"
  | "COMPLETED"
  | "DISPUTED"
  | "REFUNDED";

export interface RekberinEmailData {
  status: RekberinEmailStatus;
  badgeText: string;
  title: string;
  lead: string;
  activeStep: 1 | 2 | 3;
  roomCode: string;
  itemTitle: string;
  grossAmount: number;
  adminFee: number;
  sellerNet: number;
  verifiedAt: string;
  dealUrl: string;
  isSandbox: boolean;
  heroLabel?: string;
  nextSteps?: [string, string];
}

export interface NotificationTarget {
  userId: string;
  txCode: string;
  title: string;
  body: string;
  tone?: "primary" | "success" | "warning" | "danger";
  emailData?: Partial<RekberinEmailData>;
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function formatRp(amount: number): string {
  return `Rp ${Math.round(amount).toLocaleString("id-ID")}`;
}

function formatWib(isoOrText: string): string {
  const d = new Date(isoOrText);
  if (Number.isNaN(d.getTime())) return isoOrText;
  const formatted = d.toLocaleString("id-ID", {
    timeZone: "Asia/Jakarta",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
  return `${formatted.replace(".", ":")} WIB`;
}

function normalizeRkCode(code: string): string {
  const upper = code.trim().toUpperCase();
  if (upper.startsWith("RF-")) {
    return `RK-${upper.slice(3)}`;
  }
  return upper.startsWith("RK-") ? upper : `RK-${upper}`;
}

const DEFAULT_LOGO_WHITE_URL =
  "https://ancpagdbmplytsddvcyb.supabase.co/storage/v1/object/public/brand-assets/rekberin-logo-white.png";

export function buildRekberinEmailHtml(data: RekberinEmailData): string {
  const rkCode = normalizeRkCode(data.roomCode);
  const safeCode = escapeHtml(rkCode);
  const safeBadge = escapeHtml(data.badgeText);
  const safeTitle = escapeHtml(data.title);
  const safeLead = escapeHtml(data.lead);
  const safeItem = escapeHtml(data.itemTitle);
  const safeTime = escapeHtml(formatWib(data.verifiedAt));
  const safeUrl = escapeHtml(data.dealUrl);

  const itemPrice = Math.max(0, data.grossAmount - data.adminFee);
  const sandboxSuffix = data.isSandbox ? " &middot; SANDBOX" : "";
  const normalizedUrl = safeUrl.replace(/\/tx\/RF-/gi, "/tx/RK-");
  const logoUrl = escapeHtml(process.env.EMAIL_LOGO_WHITE_URL || DEFAULT_LOGO_WHITE_URL);

  return `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>${safeTitle}</title>
</head>
<body style="margin:0;padding:0;background-color:#F2F5FA;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#0B1220;-webkit-font-smoothing:antialiased;">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">
    ${safeCode}: ${safeTitle} - ${safeLead}
  </div>

  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;background-color:#F2F5FA;">
    <tr>
      <td align="center" style="padding:32px 16px;text-align:center;">
        <table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center" style="width:100%;max-width:520px;margin:0 auto;text-align:left;">
          <tr>
            <td>
              <!-- ONE ROUNDED ESCROW PASS CARD -->
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;background-color:#FFFFFF;border-radius:20px;overflow:hidden;border:1px solid #DDE4F0;box-shadow:0 2px 8px rgba(15,23,42,0.04);text-align:left;">
                <!-- 1. TOP SIGNATURE COBALT HERO -->
                <tr>
                  <td align="left" bgcolor="#1246E2" style="background-color:#1246E2;padding:28px 32px 28px;">
                    <!-- Header Row -->
                    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                      <tr>
                        <td align="left" style="vertical-align:middle;">
                          <img src="${logoUrl}" alt="Rekberin" width="126" height="28" style="display:block;border:0;outline:none;text-decoration:none;height:28px;width:auto;" />
                        </td>
                        <td align="right" style="vertical-align:middle;">
                          <span style="display:inline-block;background-color:#295AE8;color:#FFFFFF;font-size:11px;font-weight:600;letter-spacing:0.06em;padding:5px 10px;border-radius:999px;">
                            ${safeCode}${sandboxSuffix}
                          </span>
                        </td>
                      </tr>
                    </table>

                    <!-- Status Eyebrow -->
                    <p style="margin:26px 0 0;font-size:11px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#BDD2FF;">
                      &#9679;&nbsp;${safeBadge}
                    </p>

                    <!-- Hero Amount -->
                    <p style="margin:6px 0 10px;font-size:42px;line-height:1.05;font-weight:800;letter-spacing:-0.04em;color:#FFFFFF;">
                      ${escapeHtml(formatRp(data.grossAmount))}
                    </p>

                    <!-- Concise Copy -->
                    <p style="margin:0 0 22px;font-size:14px;line-height:1.55;color:#E0EAFF;">
                      ${safeLead}
                    </p>

                    <!-- Signature Pill CTA -->
                    <table role="presentation" cellpadding="0" cellspacing="0" border="0">
                      <tr>
                        <td bgcolor="#FFFFFF" style="background-color:#FFFFFF;border-radius:999px;">
                          <a href="${normalizedUrl}" target="_blank" style="display:inline-block;padding:13px 26px;font-size:14px;font-weight:700;color:#1246E2;text-decoration:none;border-radius:999px;">
                            Buka Deal Room &rarr;
                          </a>
                        </td>
                      </tr>
                    </table>

                    <!-- Tiny Muted Helper Line -->
                    <p style="margin:12px 0 0;font-size:12px;line-height:1.4;color:#BFD3FF;">
                      Terverifikasi via QRIS &middot; Timer auto-release 24 jam aktif
                    </p>
                  </td>
                </tr>

                <!-- 2. BOTTOM ESCROW TICKET STUB -->
                <tr>
                  <td align="left" bgcolor="#FFFFFF" style="background-color:#FFFFFF;padding:24px 32px 28px;">
                    <p style="margin:0;font-size:11px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#94A3B8;">
                      RINCIAN TRANSAKSI
                    </p>

                    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-top:12px;">
                      <tr>
                        <td style="padding:6px 0;font-size:13px;color:#64748B;">
                          Barang / Akun
                        </td>
                        <td align="right" style="padding:6px 0;font-size:13px;font-weight:600;color:#0B1220;">
                          ${safeItem}
                        </td>
                      </tr>
                      <tr>
                        <td style="padding:6px 0;font-size:13px;color:#64748B;">
                          Harga Barang
                        </td>
                        <td align="right" style="padding:6px 0;font-size:13px;font-weight:600;color:#0B1220;">
                          ${escapeHtml(formatRp(itemPrice))}
                        </td>
                      </tr>
                      <tr>
                        <td style="padding:6px 0;font-size:13px;color:#64748B;">
                          Biaya Admin
                        </td>
                        <td align="right" style="padding:6px 0;font-size:13px;font-weight:600;color:#64748B;">
                          ${escapeHtml(formatRp(data.adminFee))}
                        </td>
                      </tr>
                      <tr>
                        <td style="padding:6px 0;font-size:13px;color:#64748B;">
                          Waktu Verifikasi
                        </td>
                        <td align="right" style="padding:6px 0;font-size:13px;font-weight:600;color:#0B1220;">
                          ${safeTime}
                        </td>
                      </tr>
                    </table>

                    <!-- Soft-Blue Net Seller Highlight Box -->
                    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-top:16px;background-color:#F0F5FF;border:1px solid #DBE7FF;border-radius:10px;">
                      <tr>
                        <td style="padding:12px 16px;font-size:14px;font-weight:700;color:#0B1220;">
                          Diterima Seller
                        </td>
                        <td align="right" style="padding:12px 16px;font-size:16px;font-weight:700;letter-spacing:-0.02em;color:#1246E2;">
                          ${escapeHtml(formatRp(data.sellerNet))}
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- 3. QUIET FOOTER OUTSIDE THE CARD -->
          <tr>
            <td align="center" style="padding:20px 16px;font-size:12px;line-height:1.6;color:#64748B;text-align:center;">
              <p style="margin:0 0 4px;">
                Rekberin tidak pernah meminta kata sandi, PIN, atau OTP lewat email.
              </p>
              <p style="margin:0;word-break:break-all;">
                Tautan langsung: <a href="${normalizedUrl}" target="_blank" style="color:#64748B;text-decoration:underline;">${normalizedUrl}</a>
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

async function sendEmailViaResend(params: {
  to: string;
  subject: string;
  data: RekberinEmailData;
}) {
  const apiKey = process.env.RESEND_API_KEY?.trim();

  if (!apiKey) {
    console.info(
      `[Rekberin Email Sandbox] To: ${params.to} | Subject: ${params.subject} | ${params.data.dealUrl}`
    );
    return;
  }

  const from =
    process.env.EMAIL_FROM?.trim() || "Rekberin <onboarding@resend.dev>";
  const replyTo = process.env.EMAIL_REPLY_TO?.trim();

  const html = buildRekberinEmailHtml(params.data);
  const rkCode = normalizeRkCode(params.data.roomCode);
  const text = [
    `${params.data.title} (${rkCode})`,
    "",
    params.data.lead,
    "",
    `Total Dana: ${formatRp(params.data.grossAmount)}`,
    `Barang / Akun: ${params.data.itemTitle}`,
    `Estimasi Cair (Net Seller): ${formatRp(params.data.sellerNet)}`,
    `Waktu: ${formatWib(params.data.verifiedAt)}`,
    "",
    `Buka Deal Room: ${params.data.dealUrl}`,
    "",
    "Rekberin tidak pernah meminta kata sandi, PIN, atau kode OTP lewat email.",
  ].join("\n");

  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: [params.to],
        ...(replyTo ? { reply_to: replyTo } : {}),
        subject: params.subject,
        html,
        text,
      }),
    });
    if (!res.ok) {
      const errText = await res.text();
      console.error(`Resend API error (${res.status}):`, errText);
    }
  } catch (error) {
    console.error("Failed to send email notification:", error);
  }
}

/**
 * Mengirim notifikasi In-App (tabel notifications) + Email PaaS (Resend) ke pihak transaksi.
 * Tidak pernah melempar error agar tidak mengganggu transisi transaksi utama.
 */
export async function notifyUsers(targets: NotificationTarget[]): Promise<void> {
  if (targets.length === 0) return;

  try {
    const admin = createAdminClient();
    const appUrl =
      process.env.NEXT_PUBLIC_APP_URL?.replace(/\/$/, "") ||
      "http://localhost:3000";
    const isSandbox = process.env.NEXT_PUBLIC_SANDBOX_MODE !== "false";

    await admin.from("notifications").insert(
      targets.map((t) => ({
        user_id: t.userId,
        tx_code: t.txCode,
        title: t.title,
        body: t.body,
      }))
    );

    const uniqueUserIds = Array.from(new Set(targets.map((t) => t.userId)));
    const uniqueTxCodes = Array.from(new Set(targets.map((t) => t.txCode)));

    const [{ data: users }, { data: txRows }] = await Promise.all([
      admin.from("users").select("id, email").in("id", uniqueUserIds),
      admin
        .from("transactions")
        .select("tx_code, title, buyer_total, admin_fee, seller_net, status, updated_at")
        .in("tx_code", uniqueTxCodes),
    ]);

    const emailMap = new Map<string, string>();
    for (const u of users ?? []) {
      if (u.email) emailMap.set(u.id as string, u.email as string);
    }

    const txMap = new Map<string, (typeof txRows extends Array<infer T> | null ? T : never)>();
    for (const row of txRows ?? []) {
      txMap.set(row.tx_code as string, row);
    }

    await Promise.all(
      targets.map(async (t) => {
        const to = emailMap.get(t.userId);
        if (!to) return;

        const tx = txMap.get(t.txCode);
        const rawStatus = (t.emailData?.status ?? tx?.status ?? "FUNDED") as string;
        const mappedStatus: RekberinEmailStatus =
          rawStatus === "DELIVERED"
            ? "DELIVERED"
            : rawStatus === "COMPLETED"
              ? "COMPLETED"
              : rawStatus === "DISPUTED"
                ? "DISPUTED"
                : rawStatus === "REFUNDED"
                  ? "REFUNDED"
                  : rawStatus === "JOINED"
                    ? "JOINED"
                    : "FUNDED";

        const badgeByStatus: Record<RekberinEmailStatus, string> = {
          JOINED: "PEMBELI BERGABUNG",
          FUNDED: "DANA DIAMANKAN",
          DELIVERED: "PESANAN DIKIRIM",
          COMPLETED: "DANA DICAIRKAN",
          DISPUTED: "DALAM MEDIASI",
          REFUNDED: "DANA DIKEMBALIKAN",
        };

        const activeStepByStatus: Record<RekberinEmailStatus, 1 | 2 | 3> = {
          JOINED: 1,
          FUNDED: 2,
          DELIVERED: 3,
          DISPUTED: 2,
          COMPLETED: 3,
          REFUNDED: 3,
        };

        const rkCode = normalizeRkCode(t.txCode);
        const emailData: RekberinEmailData = {
          status: mappedStatus,
          badgeText: t.emailData?.badgeText ?? badgeByStatus[mappedStatus],
          title: t.emailData?.title ?? t.title,
          lead: t.emailData?.lead ?? t.body,
          activeStep: t.emailData?.activeStep ?? activeStepByStatus[mappedStatus],
          roomCode: rkCode,
          itemTitle: t.emailData?.itemTitle ?? (tx?.title as string | undefined) ?? "Transaksi Rekberin",
          grossAmount: t.emailData?.grossAmount ?? Number(tx?.buyer_total ?? 0),
          adminFee: t.emailData?.adminFee ?? Number(tx?.admin_fee ?? 0),
          sellerNet: t.emailData?.sellerNet ?? Number(tx?.seller_net ?? 0),
          verifiedAt: t.emailData?.verifiedAt ?? (tx?.updated_at as string | undefined) ?? new Date().toISOString(),
          dealUrl: t.emailData?.dealUrl ?? `${appUrl}/tx/${t.txCode}`,
          isSandbox: t.emailData?.isSandbox ?? isSandbox,
          heroLabel: t.emailData?.heroLabel,
          nextSteps: t.emailData?.nextSteps,
        };

        await sendEmailViaResend({
          to,
          subject: `[Rekberin ${rkCode}] ${emailData.title}`,
          data: emailData,
        });
      })
    );
  } catch (error) {
    console.error("notifyUsers error:", error);
  }
}
