import { NextResponse } from "next/server";
import { getOrderWithMerchant, submitUtr } from "@/lib/orders";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request, { params }) {
  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const utr = String(body.utr || "").replace(/\s+/g, "");
  if (!/^\d{12}$/.test(utr)) {
    return NextResponse.json({ error: "UTR must be exactly 12 digits" }, { status: 400 });
  }

  const found = await getOrderWithMerchant(params.id);
  if (!found) {
    return NextResponse.json({ error: "Order not found" }, { status: 404 });
  }

  const result = await submitUtr(found.order, utr);
  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }

  return NextResponse.json({
    success: true,
    status: result.order.status,
    utr: result.order.utr,
  });
}
