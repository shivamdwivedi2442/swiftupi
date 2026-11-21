import { NextResponse } from "next/server";
import { requireMerchantContext } from "@/lib/auth";
import { isHttpUrl } from "@/lib/urls";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function PATCH(request) {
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

  const merchant = context.merchant;
  const profile = context.profile;
  const updates = {};
  const profileUpdates = {};

  if (body.business_name !== undefined) {
    const value = String(body.business_name).trim();
    if (value.length < 2) {
      return NextResponse.json({ error: "Business name is too short" }, { status: 400 });
    }
    updates.business_name = value;
  }

  if (body.upi_id !== undefined) {
    const value = String(body.upi_id).trim();
    if (value && !value.includes("@")) {
      return NextResponse.json({ error: "Business UPI ID must contain @" }, { status: 400 });
    }
    updates.upi_id = value;
  }

  if (body.personal_upi_id !== undefined) {
    const value = String(body.personal_upi_id).trim();
    if (value && !value.includes("@")) {
      return NextResponse.json({ error: "Personal UPI ID must contain @" }, { status: 400 });
    }
    updates.personal_upi_id = value;
  }

  if (body.webhook_url !== undefined) {
    const value = String(body.webhook_url).trim();
    if (value && !isHttpUrl(value)) {
      return NextResponse.json({ error: "Webhook URL must be a valid http(s) URL" }, { status: 400 });
    }
    updates.webhook_url = value || null;
  }

  if (body.upi_mode !== undefined) {
    if (!["business", "personal"].includes(body.upi_mode)) {
      return NextResponse.json({ error: "Invalid UPI mode" }, { status: 400 });
    }
    if (body.upi_mode === "personal" && !profile.allow_personal_upi) {
      return NextResponse.json(
        { error: "Personal UPI mode is not enabled for your account" },
        { status: 403 },
      );
    }
    const nextPersonal = updates.personal_upi_id ?? merchant.personal_upi_id;
    if (body.upi_mode === "personal" && !nextPersonal) {
      return NextResponse.json(
        { error: "Add a personal UPI ID before enabling Personal UPI mode" },
        { status: 400 },
      );
    }
    updates.upi_mode = body.upi_mode;
  }

  if (body.full_name !== undefined) {
    const value = String(body.full_name).trim();
    if (!value) {
      return NextResponse.json({ error: "Full name is required" }, { status: 400 });
    }
    profileUpdates.full_name = value;
  }

  if (Object.keys(updates).length === 0 && Object.keys(profileUpdates).length === 0) {
    return NextResponse.json({ error: "No fields to update" }, { status: 400 });
  }

  const admin = context.admin;
  if (Object.keys(updates).length > 0) {
    const { error } = await admin.from("merchants").update(updates).eq("id", merchant.id);
    if (error) {
      return NextResponse.json({ error: "Failed to save merchant settings" }, { status: 500 });
    }
  }

  if (Object.keys(profileUpdates).length > 0) {
    const { error } = await admin.from("profiles").update(profileUpdates).eq("id", profile.id);
    if (error) {
      return NextResponse.json({ error: "Failed to save profile" }, { status: 500 });
    }
  }

  const [{ data: freshMerchant }, { data: freshProfile }] = await Promise.all([
    admin.from("merchants").select("*").eq("id", merchant.id).maybeSingle(),
    admin.from("profiles").select("*").eq("id", profile.id).maybeSingle(),
  ]);

  return NextResponse.json({
    success: true,
    merchant: freshMerchant,
    profile: freshProfile,
  });
}
