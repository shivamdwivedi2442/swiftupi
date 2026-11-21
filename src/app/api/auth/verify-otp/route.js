import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { ensureProfile, promoteConfiguredAdmins } from "@/lib/auth";
import { verifyTurnstile } from "@/lib/turnstile";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const allowedTypes = new Set(["signup", "email", "recovery", "magiclink", "email_change", "invite"]);

export async function POST(request) {
  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const email = String(body.email || "").trim().toLowerCase();
  const token = String(body.token || "").trim();
  const type = allowedTypes.has(body.type) ? body.type : "signup";

  if (!email || !/^\d{6}$/.test(token)) {
    return NextResponse.json({ error: "Enter the 6-digit OTP from your email" }, { status: 400 });
  }

  const turnstile = await verifyTurnstile(body.turnstileToken, request);
  if (!turnstile.success) {
    return NextResponse.json({ error: turnstile.error }, { status: 400 });
  }

  const supabase = createSupabaseServerClient();
  const { data, error } = await supabase.auth.verifyOtp({ email, token, type });

  if (error) {
    return NextResponse.json({ error: error.message || "Invalid or expired OTP" }, { status: 400 });
  }

  try {
    await promoteConfiguredAdmins();
  } catch {}

  let profile = null;
  if (data.user) {
    try {
      profile = await ensureProfile(data.user);
    } catch {}
  }

  return NextResponse.json({
    success: true,
    user: data.user
      ? {
          id: data.user.id,
          email: data.user.email,
          email_confirmed_at: data.user.email_confirmed_at,
        }
      : null,
    profile,
  });
}
