import { NextResponse } from "next/server";
import { safeEqual } from "@/lib/auth";
import { approveOrder, getOrderWithMerchant } from "@/lib/orders";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request) {
  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const configuredSecret = process.env.WEBHOOK_SECRET;
  const suppliedSecret =
    body.secretToken ||
    request.headers.get("x-webhook-secret") ||
    request.headers.get("x-swiftupi-secret") ||
    "";

  if (configuredSecret && suppliedSecret && !safeEqual(suppliedSecret, configuredSecret)) {
    return NextResponse.json({ error: "Unauthorized device" }, { status: 401 });
  }

  if (!body.paymentId) {
    return NextResponse.json({ error: "paymentId is required" }, { status: 400 });
  }

  const found = await getOrderWithMerchant(body.paymentId);
  if (!found) {
    return NextResponse.json({ error: "Order not found" }, { status: 404 });
  }

  if (found.order.status === "PAID") {
    return NextResponse.json({ message: "Order already processed" });
  }

  const result = await approveOrder(found.order.id, body.utr || null, {
    requireTwelveDigitUtr: false,
  });

  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }

  return NextResponse.json({ success: true });
}
