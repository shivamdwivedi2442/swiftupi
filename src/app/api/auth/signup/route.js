import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { promoteConfiguredAdmins } from "@/lib/auth";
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
  const password = String(body.password || "");
  const fullName = String(body.full_name || "").trim();

  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
    return NextResponse.json({ error: "Enter a valid email address" }, { status: 400 });
  }
  if (password.length < 8) {
    return NextResponse.json({ error: "Password must be at least 8 characters" }, { status: 400 });
  }
  if (!fullName) {
    return NextResponse.json({ error: "Full name is required" }, { status: 400 });
  }

  const turnstile = await verifyTurnstile(body.turnstileToken, request);
  if (!turnstile.success) {
    return NextResponse.json({ error: turnstile.error }, { status: 400 });
  }

  const supabase = createSupabaseServerClient();
  const appUrl = getAppUrl(request);

  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: { full_name: fullName },
      emailRedirectTo: `${appUrl}/auth/callback?next=/dashboard`,
    },
  });

  if (error) {
    const message = error.message || "Signup failed";
    console.error("[signup] Supabase signUp failed:", message, {
      email,
      code: error.code,
      status: error.status,
    });
    const status = /already registered|already exists/i.test(message) ? 409 : 400;
    return NextResponse.json({ error: message }, { status });
  }

  if (data.user?.id) {
    try {
      const admin = getSupabaseAdmin();
      const { error: profileError } = await admin
        .from("profiles")
        .upsert({ id: data.user.id, email, full_name: fullName }, { onConflict: "id" });
      if (profileError) {
        console.error("[signup] profile upsert failed:", profileError.message, {
          userId: data.user.id,
          code: profileError.code,
        });
      }
    } catch (profileErr) {
      console.error("[signup] profile upsert threw:", profileErr?.message || profileErr, {
        userId: data.user.id,
      });
    }
  }

  try {
    await promoteConfiguredAdmins();
  } catch {
    // Promotion is best-effort; the profile trigger still provisions the account.
  }

  const emailConfirmedAt = data.user?.email_confirmed_at || null;

  return NextResponse.json(
    {
      success: true,
      requiresVerification: !data.session || !emailConfirmedAt,
      user: data.user
        ? { id: data.user.id, email: data.user.email, email_confirmed_at: emailConfirmedAt }
        : null,
    },
    { status: 201 },
  );
}
