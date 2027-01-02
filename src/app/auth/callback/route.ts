import { NextResponse, type NextRequest } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isBlacklisted } from "@/lib/tx-code";

function getSafeNextPath(raw: string | null): string {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//")) {
    return "/dashboard";
  }
  return raw;
}

export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const code = searchParams.get("code");
  const nextPath = getSafeNextPath(searchParams.get("next"));
  const oauthError = searchParams.get("error_description") || searchParams.get("error");

  if (oauthError) {
    const url = new URL("/auth", origin);
    url.searchParams.set("error", oauthError);
    url.searchParams.set("next", nextPath);
    return NextResponse.redirect(url);
  }

  if (!code) {
    const url = new URL("/auth", origin);
    url.searchParams.set("error", "Kode otorisasi Google tidak ditemukan.");
    url.searchParams.set("next", nextPath);
    return NextResponse.redirect(url);
  }

  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase.auth.exchangeCodeForSession(code);

  if (error || !data.user) {
    const url = new URL("/auth", origin);
    url.searchParams.set("error", error?.message ?? "Gagal masuk dengan Google.");
    url.searchParams.set("next", nextPath);
    return NextResponse.redirect(url);
  }

  const admin = createAdminClient();
  const userEmail = data.user.email ?? "";

  if (userEmail) {
    const bl = await isBlacklisted(admin, [{ type: "EMAIL", value: userEmail }]);
    if (bl.blocked) {
      await supabase.auth.signOut();
      const url = new URL("/auth", origin);
      url.searchParams.set("error", `Akses ditolak: ${bl.reason}`);
      return NextResponse.redirect(url);
    }
  }

  const { data: profile } = await admin
    .from("users")
    .select("is_banned")
    .eq("id", data.user.id)
    .maybeSingle();

  if (profile?.is_banned) {
    await supabase.auth.signOut();
    const url = new URL("/auth", origin);
    url.searchParams.set("error", "Akun Anda diblokir oleh sistem.");
    return NextResponse.redirect(url);
  }

  return NextResponse.redirect(`${origin}${nextPath}`);
}
