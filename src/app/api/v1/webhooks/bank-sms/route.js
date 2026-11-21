import { NextResponse } from "next/server";
import { safeEqual } from "@/lib/auth";
import { processSmsCredit } from "@/lib/sms";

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

export async function POST(request) {
  const configuredSecret = process.env.BANK_SMS_SECRET;
  if (!configuredSecret) {
    return NextResponse.json({ error: "BANK_SMS_SECRET is not configured" }, { status: 500 });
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
  if (!suppliedSecret || !safeEqual(suppliedSecret, configuredSecret)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const result = await processSmsCredit({
    merchantId: null,
    text: String(rawText || "").trim(),
    utr: body.utr,
    amount: body.amount,
  });

  return NextResponse.json(result.body, { status: result.httpStatus });
}
