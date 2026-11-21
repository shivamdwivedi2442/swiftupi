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

  return NextResponse.json({
    status: order.status,
    amount: Number(order.amount),
    upi_uri: order.upi_uri,
    expires_at: order.expires_at,
  });
}
