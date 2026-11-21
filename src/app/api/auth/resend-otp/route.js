import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { verifyTurnstile } from "@/lib/turnstile";
import { getAppUrl } from "@/lib/urls";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request) {
  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const email = String(body.email || "").trim().toLowerCase();
  if (!email) {
    return NextResponse.json({ error: "Email is required" }, { status: 400 });
  }

  if (body.turnstileToken) {
    const turnstile = await verifyTurnstile(body.turnstileToken, request);
    if (!turnstile.success) {
      return NextResponse.json({ error: turnstile.error }, { status: 400 });
    }
  }

  const supabase = createSupabaseServerClient();
  const { error } = await supabase.auth.resend({
    type: "signup",
    email,
    options: { emailRedirectTo: `${getAppUrl(request)}/auth/callback?next=/dashboard` },
  });

  if (error) {
    return NextResponse.json({ error: error.message || "Could not resend OTP" }, { status: 400 });
  }

  return NextResponse.json({ success: true });
}
