import { NextResponse } from "next/server";
import { z } from "zod";
import { submitPersonalOrderUtr } from "@/lib/personal";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const submitSchema = z
  .object({
    order_id: z.string().uuid().optional(),
    id: z.string().uuid().optional(),
    utr: z
      .string()
      .trim()
      .regex(/^\d{12}$/, "Enter a valid 12-digit UPI reference / UTR number"),
  })
  .refine((value) => Boolean(value.order_id || value.id), {
    message: "order_id is required",
    path: ["order_id"],
  });

export async function POST(request) {
  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  let input;
  try {
    input = submitSchema.parse(body);
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: error.errors }, { status: 400 });
    }
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  const result = await submitPersonalOrderUtr({
    orderId: input.order_id || input.id,
    utr: input.utr,
  });

  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }

  return NextResponse.json({
    success: true,
    already_processed: Boolean(result.alreadyProcessed),
    status: result.order.status,
    utr_or_ref: result.order.utr_or_ref || null,
  });
}
