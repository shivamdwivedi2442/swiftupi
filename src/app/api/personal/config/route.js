import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { requireUserContext } from "@/lib/auth";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { getAppUrl } from "@/lib/urls";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function webhookUrl(request) {
  return `${getAppUrl(request)}/api/webhooks/gmail-payment`;
}

export async function GET(request) {
  const context = await requireUserContext();
  if (!context.ok) {
    return NextResponse.json({ error: context.error }, { status: context.status });
  }

  const admin = getSupabaseAdmin();
  const { data: config } = await admin
    .from("user_upi_configs")
    .select("*")
    .eq("user_id", context.user.id)
    .maybeSingle();

  return NextResponse.json({
    config: config || null,
    webhook_url: webhookUrl(request),
  });
}

export async function POST(request) {
  const context = await requireUserContext();
  if (!context.ok) {
    return NextResponse.json({ error: context.error }, { status: context.status });
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const admin = getSupabaseAdmin();
  const { data: existing } = await admin
    .from("user_upi_configs")
    .select("*")
    .eq("user_id", context.user.id)
    .maybeSingle();

  const updates = {};

  if (body.upi_id !== undefined) {
    const upiId = String(body.upi_id).trim();
    if (!upiId || !upiId.includes("@")) {
      return NextResponse.json(
        { error: "Enter a valid personal UPI ID (for example name@fam)" },
        { status: 400 },
      );
    }
    updates.upi_id = upiId;
  }

  if (body.payee_name !== undefined) {
    const payeeName = String(body.payee_name).trim();
    if (!payeeName) {
      return NextResponse.json({ error: "Display name is required" }, { status: 400 });
    }
    updates.payee_name = payeeName;
  }

  if (body.is_active !== undefined) {
    updates.is_active = Boolean(body.is_active);
  }

  if (body.regenerate_secret === true) {
    updates.webhook_secret = crypto.randomBytes(32).toString("hex");
  }

  if (!existing) {
    if (!updates.upi_id) {
      return NextResponse.json({ error: "Personal UPI ID is required" }, { status: 400 });
    }

    const fallbackName =
      context.profile?.full_name ||
      (context.user.email ? context.user.email.split("@")[0] : "") ||
      "Personal UPI";

    const { data: config, error } = await admin
      .from("user_upi_configs")
      .insert({
        user_id: context.user.id,
        upi_id: updates.upi_id,
        payee_name: updates.payee_name || fallbackName,
        webhook_secret: crypto.randomBytes(32).toString("hex"),
        is_active: updates.is_active ?? true,
      })
      .select("*")
      .maybeSingle();

    if (error) {
      console.error("Personal UPI config insert error:", error);
      return NextResponse.json({ error: "Could not save personal UPI settings" }, { status: 500 });
    }

    return NextResponse.json({
      success: true,
      config,
      webhook_url: webhookUrl(request),
    });
  }

  if (Object.keys(updates).length === 0) {
    return NextResponse.json({ error: "No fields to update" }, { status: 400 });
  }

  const { data: config, error } = await admin
    .from("user_upi_configs")
    .update(updates)
    .eq("user_id", context.user.id)
    .select("*")
    .maybeSingle();

  if (error) {
    console.error("Personal UPI config update error:", error);
    return NextResponse.json({ error: "Could not save personal UPI settings" }, { status: 500 });
  }

  return NextResponse.json({
    success: true,
    config,
    webhook_url: webhookUrl(request),
  });
}

export async function PATCH(request) {
  return POST(request);
}
