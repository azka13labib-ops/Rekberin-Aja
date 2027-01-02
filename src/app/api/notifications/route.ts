import { NextRequest } from "next/server";
import { z } from "zod";
import { getAuthenticatedUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { err, ok, zodErr } from "@/lib/api-response";

export async function GET() {
  const auth = await getAuthenticatedUser();
  if (!auth) {
    return err("UNAUTHORIZED", "Silakan login terlebih dahulu", 401);
  }

  const admin = createAdminClient();
  const { data, error } = await admin
    .from("notifications")
    .select("*")
    .eq("user_id", auth.userId)
    .order("created_at", { ascending: false })
    .limit(20);

  if (error) {
    return err("INTERNAL_ERROR", "Gagal mengambil notifikasi", 500);
  }

  const items = data ?? [];
  const unreadCount = items.filter((n) => !n.is_read).length;

  return ok({ notifications: items, unreadCount });
}

const MarkReadSchema = z.object({
  id: z.string().uuid().optional(),
});

export async function PATCH(request: NextRequest) {
  const auth = await getAuthenticatedUser();
  if (!auth) {
    return err("UNAUTHORIZED", "Silakan login terlebih dahulu", 401);
  }

  let body: unknown = {};
  try {
    body = await request.json();
  } catch {
    body = {};
  }

  const parsed = MarkReadSchema.safeParse(body);
  if (!parsed.success) {
    return zodErr(parsed.error);
  }

  const admin = createAdminClient();
  let query = admin
    .from("notifications")
    .update({ is_read: true })
    .eq("user_id", auth.userId);

  if (parsed.data.id) {
    query = query.eq("id", parsed.data.id);
  } else {
    query = query.eq("is_read", false);
  }

  const { error } = await query;
  if (error) {
    return err("INTERNAL_ERROR", "Gagal memperbarui status notifikasi", 500);
  }

  return ok({ updated: true });
}
