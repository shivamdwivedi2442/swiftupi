import { NextResponse } from "next/server";
import { requireMerchantContext } from "@/lib/auth";
import { approveOrder } from "@/lib/orders";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request, { params }) {
  const context = await requireMerchantContext();
  if (!context.ok) {
    return NextResponse.json({ error: context.error }, { status: context.status });
  }

  const { data: order } = await context.admin
    .from("orders")
    .select("id, merchant_id")
    .eq("id", params.id)
    .maybeSingle();

  if (!order || order.merchant_id !== context.merchant.id) {
    return NextResponse.json({ error: "Order not found" }, { status: 404 });
  }

  let body = {};
  try {
    body = await request.json();
  } catch {
    body = {};
  }

  const result = await approveOrder(params.id, body.utr || null);
  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }

  return NextResponse.json({
    success: true,
    already_processed: result.alreadyProcessed,
    status: result.order.status,
    utr: result.order.utr,
    webhook: result.webhook
      ? {
          delivered: result.webhook.delivered,
          skipped: result.webhook.skipped,
          response_code: result.webhook.responseCode,
          error: result.webhook.error,
        }
      : null,
  });
}
