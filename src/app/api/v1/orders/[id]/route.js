import { NextResponse } from "next/server";
import { expireOrderIfNeeded, getOrderWithMerchant } from "@/lib/orders";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_request, { params }) {
  const found = await getOrderWithMerchant(params.id);
  if (!found) {
    return NextResponse.json({ error: "Order not found" }, { status: 404 });
  }

  const order = await expireOrderIfNeeded(found.order);
  const { merchant } = found;

  return NextResponse.json({
    id: order.id,
    merchant_id: order.merchant_id,
    order_id: order.order_id,
    amount: Number(order.amount),
    currency: order.currency,
    status: order.status,
    payment_mode: order.payment_mode,
    utr: order.utr,
    customer_email: order.customer_email,
    redirect_url: order.redirect_url,
    callback_url: order.callback_url,
    metadata: order.metadata,
    upi_uri: order.upi_uri,
    expires_at: order.expires_at,
    paid_at: order.paid_at,
    created_at: order.created_at,
    merchant_name: merchant.business_name,
    merchant_upi_id: merchant.upi_id,
  });
}
