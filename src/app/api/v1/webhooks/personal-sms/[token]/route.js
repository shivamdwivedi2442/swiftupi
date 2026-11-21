import { NextResponse } from "next/server";
import { safeEqual } from "@/lib/auth";
import { processSmsCredit } from "@/lib/sms";
import { getSupabaseAdmin } from "@/lib/supabase/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function extractSecret(request, body) {
  const headerSecret =
    request.headers.get("x-bank-sms-secret") || request.headers.get("x-webhook-secret") || "";
  const authorization = request.headers.get("authorization") || "";
  const bearer = authorization.toLowerCase().startsWith("bearer ")
    ? authorization.slice(7).trim()
    : "";
  return headerSecret || bearer || body.secret || "";
}

export async function POST(request, { params }) {
  const token = params.token;
  if (!token) {
    return NextResponse.json({ error: "Missing webhook token" }, { status: 401 });
  }

  const supabase = getSupabaseAdmin();
  const { data: merchant } = await supabase
    .from("merchants")
    .select("*")
    .eq("sms_webhook_secret", token)
    .maybeSingle();

  if (!merchant) {
    return NextResponse.json({ error: "Invalid webhook token" }, { status: 401 });
  }

  const contentType = request.headers.get("content-type") || "";
  let body = {};
  let rawText = "";

  if (contentType.includes("application/json")) {
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
    }
    rawText = body.text || body.message || body.sms || body.body || "";
  } else {
    rawText = await request.text();
  }

  const suppliedSecret = extractSecret(request, body);
  if (suppliedSecret && !safeEqual(suppliedSecret, token)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", merchant.user_id)
    .maybeSingle();

  if (!profile || profile.is_suspended || !profile.allow_personal_upi) {
    return NextResponse.json(
      { error: "Personal UPI mode is not enabled for this merchant" },
      { status: 403 },
    );
  }

  const result = await processSmsCredit({
    merchantId: merchant.id,
    text: String(rawText || "").trim(),
    utr: body.utr,
    amount: body.amount,
  });

  return NextResponse.json(result.body, { status: result.httpStatus });
}
