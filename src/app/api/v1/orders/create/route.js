import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { authenticateApiKey } from "@/lib/auth";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { getAppUrl } from "@/lib/urls";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const createOrderSchema = z.object({
  amount: z.coerce.number().positive(),
  order_id: z.string().min(1),
  customer_email: z.string().email().optional(),
  callback_url: z.string().url().optional(),
  redirect_url: z.string().url().optional(),
  metadata: z.record(z.unknown()).optional(),
});

export async function POST(request) {
  const auth = await authenticateApiKey(request);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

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

  const { merchant, profile } = auth;
  let upiId = merchant.upi_id;
  let paymentMode = "business";

  if (
    merchant.upi_mode === "personal" &&
    profile?.allow_personal_upi &&
    !profile?.is_suspended &&
    merchant.personal_upi_id
  ) {
    upiId = merchant.personal_upi_id;
    paymentMode = "personal";
  }

  if (!upiId) {
    return NextResponse.json({ error: "Merchant UPI is not configured" }, { status: 500 });
  }

  const paymentId = crypto.randomUUID();
  const expiresAt = new Date(Date.now() + 10 * 60 * 1000);
  const redirectUrl = input.redirect_url || input.callback_url || null;

  const upiUri =
    `upi://pay?pa=${encodeURIComponent(upiId)}` +
    `&pn=${encodeURIComponent(merchant.business_name || "Merchant")}` +
    `&am=${input.amount}` +
    `&cu=INR` +
    `&tr=${encodeURIComponent(paymentId)}` +
    `&tn=${encodeURIComponent(input.order_id)}`;

  const supabase = getSupabaseAdmin();
  const { error } = await supabase.from("orders").insert({
    id: paymentId,
    merchant_id: merchant.id,
    order_id: input.order_id,
    amount: input.amount,
    currency: "INR",
    status: "PENDING",
    payment_mode: paymentMode,
    customer_email: input.customer_email || null,
    redirect_url: redirectUrl,
    callback_url: input.callback_url || null,
    metadata: input.metadata || {},
    upi_uri: upiUri,
    expires_at: expiresAt.toISOString(),
  });

  if (error) {
    console.error("Order creation error:", error);
    return NextResponse.json({ error: "Failed to create order" }, { status: 500 });
  }

  return NextResponse.json(
    {
      payment_id: paymentId,
      checkout_url: `${getAppUrl(request)}/pay/${paymentId}`,
      upi_uri: upiUri,
      expires_at: expiresAt.toISOString(),
    },
    { status: 201 },
  );
}
