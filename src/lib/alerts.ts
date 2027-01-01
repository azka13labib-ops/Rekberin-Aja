export type AlertLevel = "INFO" | "WARNING" | "CRITICAL";

export async function sendAdminAlert(params: {
  level: AlertLevel;
  title: string;
  message: string;
  metadata?: Record<string, unknown>;
}): Promise<void> {
  const webhookUrl = process.env.ADMIN_ALERT_WEBHOOK_URL?.trim();
  const prefix = `[RekberFlow ${params.level}] ${params.title}`;

  if (!webhookUrl) {
    console.warn(prefix, params.message, params.metadata ?? {});
    return;
  }

  const content = [
    `**${prefix}**`,
    params.message,
    params.metadata ? `\`\`\`json\n${JSON.stringify(params.metadata, null, 2)}\n\`\`\`` : "",
  ]
    .filter(Boolean)
    .join("\n");

  try {
    await fetch(webhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ content, text: content }),
    });
  } catch (error) {
    console.error("Failed to send admin alert webhook:", error);
  }
}
