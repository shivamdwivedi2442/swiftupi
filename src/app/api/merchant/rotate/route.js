import { NextResponse } from "next/server";
import { generateApiCredentials, requireMerchantContext } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const allowed = new Set(["api_key", "api_secret", "webhook_secret", "sms_webhook_secret", "all"]);

export async function POST(request) {
  const context = await requireMerchantContext();
  if (!context.ok) {
    return NextResponse.json({ error: context.error }, { status: context.status });
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const target = allowed.has(body.target) ? body.target : null;
  if (!target) {
    return NextResponse.json({ error: "Invalid rotation target" }, { status: 400 });
  }

  if (target === "sms_webhook_secret" && !context.profile.allow_personal_upi) {
    return NextResponse.json(
      { error: "Personal UPI mode is not enabled for your account" },
      { status: 403 },
    );
  }

  const generated = generateApiCredentials();
  const updates = {};

  if (target === "all" || target === "api_key") updates.api_key = generated.apiKey;
  if (target === "all" || target === "api_secret") updates.api_secret = generated.apiSecret;
  if (target === "all" || target === "webhook_secret") {
    updates.webhook_secret = generated.webhookSecret;
  }
  if (target === "all" || target === "sms_webhook_secret") {
    updates.sms_webhook_secret = generated.smsWebhookSecret;
  }

  const { data, error } = await context.admin
    .from("merchants")
    .update(updates)
    .eq("id", context.merchant.id)
    .select("*")
    .maybeSingle();

  if (error) {
    return NextResponse.json({ error: "Failed to rotate credentials" }, { status: 500 });
  }

  return NextResponse.json({ success: true, merchant: data, rotated: Object.keys(updates) });
}
