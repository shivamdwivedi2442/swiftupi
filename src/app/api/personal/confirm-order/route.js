import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUserContext } from "@/lib/auth";
import { confirmPersonalOrderById } from "@/lib/personal";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const confirmSchema = z
  .object({
    order_id: z.string().uuid().optional(),
    id: z.string().uuid().optional(),
  })
  .refine((value) => Boolean(value.order_id || value.id), {
    message: "order_id is required",
    path: ["order_id"],
  });

export async function POST(request) {
  const context = await requireUserContext();
  if (!context.ok) {
    return NextResponse.json({ error: context.error }, { status: context.status });
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  let input;
  try {
    input = confirmSchema.parse(body);
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: error.errors }, { status: 400 });
    }
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  const result = await confirmPersonalOrderById({
    orderId: input.order_id || input.id,
    userId: context.user.id,
  });

  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }

  return NextResponse.json({
    success: true,
    already_processed: Boolean(result.alreadyProcessed),
    status: result.order.status,
    confirmed_at: result.order.confirmed_at || null,
  });
}
