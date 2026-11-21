import { NextResponse } from "next/server";
import { requireMerchantContext } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const context = await requireMerchantContext();
  if (!context.ok) {
    return NextResponse.json({ error: context.error }, { status: context.status });
  }

  const { data, error } = await context.admin
    .from("webhook_logs")
    .select("*")
    .eq("merchant_id", context.merchant.id)
    .order("created_at", { ascending: false })
    .limit(150);

  if (error) {
    return NextResponse.json({ error: "Failed to load webhook logs" }, { status: 500 });
  }

  return NextResponse.json({ logs: data || [] });
}
