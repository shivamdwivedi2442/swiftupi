import { NextResponse } from "next/server";
import { requireUserContext } from "@/lib/auth";
import { cleanupExpiredPersonalOrders } from "@/lib/personal";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const context = await requireUserContext();
  if (!context.ok) {
    return NextResponse.json({ error: context.error }, { status: context.status });
  }

  await cleanupExpiredPersonalOrders(context.user.id);

  const { data, error } = await context.admin
    .from("personal_payment_orders")
    .select("*")
    .eq("user_id", context.user.id)
    .order("created_at", { ascending: false })
    .limit(100);

  if (error) {
    return NextResponse.json({ error: "Failed to load personal orders" }, { status: 500 });
  }

  return NextResponse.json({ orders: data || [] });
}
