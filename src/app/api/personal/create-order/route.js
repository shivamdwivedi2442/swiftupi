import { NextResponse } from "next/server";
import { z } from "zod";
import { getAuthContext } from "@/lib/auth";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { getAppUrl } from "@/lib/urls";
import {
  allocatePersonalOrder,
  normalizeAmountToPaise,
  toPublicPersonalOrder,
} from "@/lib/personal";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const createOrderSchema = z
  .object({
    base_amount: z.coerce.number().positive().max(99999999),
    user_id: z.string().uuid().optional(),
    upi_id: z.string().min(3).optional(),
  })
  .refine((value) => Boolean(value.user_id || value.upi_id), {
    message: "user_id or upi_id is required",
    path: ["user_id"],
  });

async function resolveConfig(input) {
  const admin = getSupabaseAdmin();

  if (input.user_id) {
    const { data } = await admin
      .from("user_upi_configs")
      .select("*")
      .eq("user_id", input.user_id)
      .maybeSingle();
    return data || null;
  }

  const { data } = await admin
    .from("user_upi_configs")
    .select("*")
    .eq("upi_id", input.upi_id)
    .eq("is_active", true)
    .order("created_at", { ascending: true })
    .limit(1);

  return data?.[0] || null;
}

export async function POST(request) {
  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  let input;
  try {
    input = createOrderSchema.parse(body);
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: error.errors }, { status: 400 });
    }
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  const config = await resolveConfig(input);
  if (!config || config.is_active === false) {
    return NextResponse.json(
      { error: "Personal UPI is not configured or is inactive for this receiver" },
      { status: 404 },
    );
  }

  const baseAmountPaise = normalizeAmountToPaise(input.base_amount);
  if (!baseAmountPaise) {
    return NextResponse.json({ error: "Enter a valid amount" }, { status: 400 });
  }

  let payerId = null;
  try {
    const context = await getAuthContext();
    payerId = context?.user?.id || null;
  } catch {
    payerId = null;
  }

  const result = await allocatePersonalOrder({
    userId: config.user_id,
    baseAmountPaise,
    payerId,
  });

  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }

  const publicOrder = toPublicPersonalOrder(result.order, config);

  return NextResponse.json(
    {
      success: true,
      order: publicOrder,
      checkout_url: `${getAppUrl(request)}/pay/personal/${result.order.id}`,
      upi_uri: publicOrder.upi_uri,
      expires_at: result.order.expires_at,
    },
    { status: 201 },
  );
}
