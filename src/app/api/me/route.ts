import { getAuthenticatedUser } from "@/lib/auth";
import { ok } from "@/lib/api-response";

export async function GET() {
  const auth = await getAuthenticatedUser();
  if (!auth) {
    return ok({ authenticated: false, user: null });
  }

  return ok({
    authenticated: true,
    user: {
      id: auth.userId,
      email: auth.email,
      fullName: auth.fullName,
      role: auth.role,
    },
  });
}
