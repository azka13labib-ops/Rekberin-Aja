import { createServerSupabaseClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import type { UserRole } from "@/types/escrow";

export interface AuthenticatedContext {
  userId: string;
  email: string;
  role: UserRole;
  fullName: string | null;
  phone: string | null;
  isBanned: boolean;
}

export async function getAuthenticatedUser(): Promise<AuthenticatedContext | null> {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    return null;
  }

  const admin = createAdminClient();
  const { data: profile } = await admin
    .from("users")
    .select("id, email, full_name, phone, role, is_banned")
    .eq("id", user.id)
    .single();

  if (!profile) {
    // Fallback: ensure profile row exists if trigger hadn't run
    const fallbackEmail = user.email ?? `${user.id}@rekberflow.local`;
    const fallbackName =
      (user.user_metadata?.full_name as string | undefined) ??
      fallbackEmail.split("@")[0] ??
      "User";

    await admin
      .from("users")
      .upsert(
        { id: user.id, email: fallbackEmail, full_name: fallbackName },
        { onConflict: "id" }
      );

    return {
      userId: user.id,
      email: fallbackEmail,
      role: "USER",
      fullName: fallbackName,
      phone: null,
      isBanned: false,
    };
  }

  return {
    userId: profile.id as string,
    email: profile.email as string,
    role: (profile.role as UserRole) ?? "USER",
    fullName: (profile.full_name as string | null) ?? null,
    phone: (profile.phone as string | null) ?? null,
    isBanned: Boolean(profile.is_banned),
  };
}
