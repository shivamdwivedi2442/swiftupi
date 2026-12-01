import { NextResponse } from "next/server";
import {
  expirePersonalOrderIfNeeded,
  getPersonalOrder,
  toPublicPersonalOrder,
} from "@/lib/personal";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");

  if (!id) {
    return NextResponse.json({ error: "Order id is required" }, { status: 400 });
  }

  const found = await getPersonalOrder(id);
  if (!found) {
    return NextResponse.json({ error: "Order not found" }, { status: 404 });
  }

  const order = await expirePersonalOrderIfNeeded(found.order);

  return NextResponse.json({
    success: true,
    order: toPublicPersonalOrder(order, found.config),
  });
}
