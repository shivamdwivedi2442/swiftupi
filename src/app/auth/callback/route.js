import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { promoteConfiguredAdmins } from "@/lib/auth";
import { getAppUrl, safeNextPath } from "@/lib/urls";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const allowedTypes = new Set(["signup", "email", "recovery", "magiclink", "email_change", "invite"]);

export async function GET(request) {
  const requestUrl = new URL(request.url);
  const code = requestUrl.searchParams.get("code");
  const tokenHash = requestUrl.searchParams.get("token_hash");
  const rawType = requestUrl.searchParams.get("type") || "email";
  const type = allowedTypes.has(rawType) ? rawType : "email";
  const next = safeNextPath(requestUrl.searchParams.get("next"));
  const appUrl = getAppUrl(request);

  const supabase = createSupabaseServerClient();

  try {
    if (code) {
      const { error } = await supabase.auth.exchangeCodeForSession(code);
      if (error) throw error;
    } else if (tokenHash) {
      const { error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash });
      if (error) throw error;
    } else {
      return NextResponse.redirect(`${appUrl}/login?error=Missing%20authentication%20code`);
    }

    try {
      await promoteConfiguredAdmins();
    } catch {
      // Best effort.
    }

    return NextResponse.redirect(`${appUrl}${next}`);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Authentication failed";
    return NextResponse.redirect(`${appUrl}/login?error=${encodeURIComponent(message)}`);
  }
}
