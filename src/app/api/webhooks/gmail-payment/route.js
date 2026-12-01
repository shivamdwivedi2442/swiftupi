import { NextResponse } from "next/server";
import { handleGmailWebhook } from "@/lib/personal";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request) {
  const secret =
    request.headers.get("x-webhook-secret") ||
    request.headers.get("x-bank-sms-secret") ||
    "";

  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const result = await handleGmailWebhook({ secret, body });
  return NextResponse.json(result.body, { status: result.status });
}
