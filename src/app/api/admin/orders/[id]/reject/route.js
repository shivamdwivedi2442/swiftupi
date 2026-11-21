import { NextResponse } from "next/server";
import { requireSuperAdminContext } from "@/lib/auth";
import { rejectOrder } from "@/lib/orders";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request, { params }) {
  const context = await requireSuperAdminContext();
  if (!context.ok) {
    return NextResponse.json({ error: context.error }, { status: context.status });
  }

  const result = await rejectOrder(params.id);
  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }

  return NextResponse.json({
    success: true,
    already_processed: result.alreadyProcessed,
    status: result.order.status,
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
