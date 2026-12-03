import crypto from "node:crypto";
import { getSupabaseAdmin } from "./supabase/admin";
import { parseAmount, parseUtr } from "./sms";

export const PERSONAL_ORDER_TTL_MS = 15 * 60 * 1000;
export const PERSONAL_AMOUNT_OFFSETS = 99;

export function normalizeAmountToPaise(value) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed <= 0) return null;
  return Math.round(parsed * 100);
}

export function paiseToAmountString(paise) {
  return (paise / 100).toFixed(2);
}

export function buildPersonalUpiUri({ upiId, payeeName, amount }) {
  const am = Number(amount).toFixed(2);
  return (
    `upi://pay?pa=${encodeURIComponent(upiId || "")}` +
    `&pn=${encodeURIComponent(payeeName || "Personal UPI")}` +
    `&am=${am}&cu=INR`
  );
}

function parseReference(text) {
  if (!text) return null;
  const match =
    /(?:UTR|Ref(?:erence)?(?:\s*(?:No|Number))?|Txn(?:\s*ID)?|Transaction\s*(?:ID|No))\s*[:#-]?\s*([A-Za-z0-9]{6,32})/i.exec(
      text,
    );
  return match?.[1] || null;
}

export function parseGmailPayment({ emailSubject = "", emailBody = "" } = {}) {
  const text = `${emailSubject}\n${emailBody}`;
  const amount = parseAmount(text);
  const utr = parseUtr(text) || parseReference(text);
  return { amount, utr };
}

export async function cleanupExpiredPersonalOrders(userId) {
  if (!userId) return;
  const supabase = getSupabaseAdmin();
  await supabase
    .from("personal_payment_orders")
    .update({ status: "expired" })
    .eq("user_id", userId)
    .eq("status", "pending")
    .lte("expires_at", new Date().toISOString());
}

export async function getPersonalConfig(userId) {
  if (!userId) return null;
  const supabase = getSupabaseAdmin();
  const { data } = await supabase
    .from("user_upi_configs")
    .select("*")
    .eq("user_id", userId)
    .maybeSingle();
  return data || null;
}

export async function getPersonalOrder(orderId) {
  if (!orderId) return null;
  const supabase = getSupabaseAdmin();
  const { data: order } = await supabase
    .from("personal_payment_orders")
    .select("*")
    .eq("id", orderId)
    .maybeSingle();

  if (!order) return null;

  const { data: config } = await supabase
    .from("user_upi_configs")
    .select("*")
    .eq("user_id", order.user_id)
    .maybeSingle();

  return { order, config: config || null };
}

export async function expirePersonalOrderIfNeeded(order) {
  if (!order || order.status !== "pending") return order;
  if (new Date(order.expires_at).getTime() > Date.now()) return order;

  const supabase = getSupabaseAdmin();
  const { data } = await supabase
    .from("personal_payment_orders")
    .update({ status: "expired" })
    .eq("id", order.id)
    .eq("status", "pending")
    .select("*")
    .maybeSingle();

  return data || { ...order, status: "expired" };
}

export function toPublicPersonalOrder(order, config) {
  if (!order) return null;
  return {
    id: order.id,
    base_amount: Number(order.base_amount),
    unique_amount: Number(order.unique_amount),
    status: order.status,
    expires_at: order.expires_at,
    utr_or_ref: order.utr_or_ref || null,
    confirmed_at: order.confirmed_at || null,
    created_at: order.created_at,
    upi_id: config?.upi_id || "",
    payee_name: config?.payee_name || "Personal UPI",
    upi_uri: config
      ? buildPersonalUpiUri({
          upiId: config.upi_id,
          payeeName: config.payee_name,
          amount: order.unique_amount,
        })
      : null,
  };
}

export async function allocatePersonalOrder({
  userId,
  baseAmountPaise,
  payerId = null,
}) {
  if (!userId || !baseAmountPaise) {
    return { ok: false, status: 400, error: "A receiver and amount are required" };
  }

  const supabase = getSupabaseAdmin();

  // Free any expired locks before allocating a new paise slot.
  await cleanupExpiredPersonalOrders(userId);

  const { data: lockedRows, error: lockError } = await supabase
    .from("personal_payment_orders")
    .select("unique_amount")
    .eq("user_id", userId)
    .in("status", ["pending", "verifying"]);

  if (lockError) {
    return { ok: false, status: 500, error: "Could not check locked payment amounts" };
  }

  const locked = new Set(
    (lockedRows || []).map((row) => Math.round(Number(row.unique_amount) * 100)),
  );

  const available = [];
  for (let offset = 1; offset <= PERSONAL_AMOUNT_OFFSETS; offset += 1) {
    const slot = baseAmountPaise + offset;
    if (!locked.has(slot)) available.push(slot);
  }

  if (available.length === 0) {
    return {
      ok: false,
      status: 429,
      error:
        "All payment slots for this amount are currently busy. Please try again in a few minutes.",
    };
  }

  for (let i = available.length - 1; i > 0; i -= 1) {
    const j = crypto.randomInt(0, i + 1);
    [available[i], available[j]] = [available[j], available[i]];
  }

  const expiresAt = new Date(Date.now() + PERSONAL_ORDER_TTL_MS).toISOString();
  let conflicts = 0;

  for (const slot of available) {
    if (conflicts > 5) break;

    const { data, error } = await supabase
      .from("personal_payment_orders")
      .insert({
        user_id: userId,
        payer_id: payerId,
        base_amount: paiseToAmountString(baseAmountPaise),
        unique_amount: paiseToAmountString(slot),
        status: "pending",
        expires_at: expiresAt,
      })
      .select("*")
      .maybeSingle();

    if (!error && data) {
      return { ok: true, order: data };
    }

    if (error?.code === "23505") {
      // Another concurrent request grabbed this paise slot; try the next one.
      conflicts += 1;
      continue;
    }

    console.error("Personal order allocation error:", error);
    return { ok: false, status: 500, error: "Failed to create personal payment order" };
  }

  return {
    ok: false,
    status: 429,
    error:
      "All payment slots for this amount are currently busy. Please try again in a few minutes.",
  };
}

export async function confirmPersonalOrderByAmount({ userId, amountPaise, utr }) {
  if (!userId || !amountPaise) {
    return { ok: false, status: 400, error: "A receiver and amount are required" };
  }

  const supabase = getSupabaseAdmin();
  await cleanupExpiredPersonalOrders(userId);

  const nowIso = new Date().toISOString();
  const amount = paiseToAmountString(amountPaise);

  const { data: activeOrders, error } = await supabase
    .from("personal_payment_orders")
    .select("*")
    .eq("user_id", userId)
    .eq("unique_amount", amount)
    .in("status", ["pending", "verifying"])
    .order("created_at", { ascending: false })
    .limit(5);

  if (error) {
    return { ok: false, status: 500, error: "Could not look up the matching order" };
  }

  // A verifying order may have outlived the payment window but still deserves
  // confirmation when a delayed Gmail alert finally arrives.
  const order = (activeOrders || []).find(
    (row) => row.status === "verifying" || new Date(row.expires_at).getTime() > Date.now(),
  );

  if (!order) {
    return { ok: false, status: 404, error: "No matching pending order found" };
  }

  const { data: updated, error: updateError } = await supabase
    .from("personal_payment_orders")
    .update({
      status: "confirmed",
      confirmed_at: nowIso,
      utr_or_ref: utr ? String(utr) : order.utr_or_ref || null,
    })
    .eq("id", order.id)
    .in("status", ["pending", "verifying"])
    .select("*")
    .maybeSingle();

  if (updateError) {
    if (updateError.code === "23505") {
      return {
        ok: false,
        status: 409,
        error: "This UTR is already linked to another order",
      };
    }
    return { ok: false, status: 500, error: "Failed to confirm the order" };
  }

  if (!updated) {
    return { ok: false, status: 409, error: "Order is no longer awaiting payment" };
  }

  return { ok: true, order: updated };
}

export async function rejectPersonalOrder(orderId) {
  if (!orderId) return { ok: false, status: 400, error: "Order id is required" };

  const supabase = getSupabaseAdmin();
  const { data: order } = await supabase
    .from("personal_payment_orders")
    .select("*")
    .eq("id", orderId)
    .maybeSingle();

  if (!order) return { ok: false, status: 404, error: "Order not found" };

  if (order.status === "rejected") {
    return { ok: true, order, alreadyProcessed: true };
  }

  if (!["pending", "verifying"].includes(order.status)) {
    return {
      ok: false,
      status: 409,
      error: `Order is already ${order.status}`,
    };
  }

  const { data, error } = await supabase
    .from("personal_payment_orders")
    .update({ status: "rejected" })
    .eq("id", orderId)
    .in("status", ["pending", "verifying"])
    .select("*")
    .maybeSingle();

  if (error) {
    return { ok: false, status: 500, error: "Failed to reject the order" };
  }

  if (!data) {
    return { ok: false, status: 409, error: "Order is no longer awaiting payment" };
  }

  return { ok: true, order: data, alreadyProcessed: false };
}

export async function submitPersonalOrderUtr({ orderId, utr }) {
  if (!orderId) return { ok: false, status: 400, error: "Order id is required" };

  const normalized = String(utr || "").trim();
  if (!/^\d{12}$/.test(normalized)) {
    return {
      ok: false,
      status: 400,
      error: "Enter a valid 12-digit UPI reference / UTR number",
    };
  }

  const supabase = getSupabaseAdmin();
  const { data: order } = await supabase
    .from("personal_payment_orders")
    .select("*")
    .eq("id", orderId)
    .maybeSingle();

  if (!order) return { ok: false, status: 404, error: "Order not found" };

  const current = await expirePersonalOrderIfNeeded(order);

  if (current.status === "confirmed") {
    return { ok: true, order: current, alreadyProcessed: true };
  }

  if (!["pending", "verifying"].includes(current.status)) {
    return { ok: false, status: 409, error: `Order is already ${current.status}` };
  }

  if (current.status === "verifying" && current.utr_or_ref && current.utr_or_ref !== normalized) {
    return {
      ok: false,
      status: 409,
      error: "A different UTR is already awaiting verification for this order",
    };
  }

  const { data: used } = await supabase
    .from("personal_payment_orders")
    .select("id")
    .eq("utr_or_ref", normalized)
    .neq("status", "rejected")
    .neq("id", orderId)
    .limit(1)
    .maybeSingle();

  if (used) {
    return {
      ok: false,
      status: 409,
      error: "This UTR has already been submitted for another order",
    };
  }

  const { data: updated, error: updateError } = await supabase
    .from("personal_payment_orders")
    .update({ utr_or_ref: normalized, status: "verifying" })
    .eq("id", orderId)
    .in("status", ["pending", "verifying"])
    .select("*")
    .maybeSingle();

  if (updateError) {
    if (updateError.code === "23505") {
      return {
        ok: false,
        status: 409,
        error: "This UTR has already been submitted for another order",
      };
    }
    return { ok: false, status: 500, error: "Failed to submit the UTR" };
  }

  if (!updated) {
    return { ok: false, status: 409, error: "Order is no longer awaiting payment" };
  }

  return { ok: true, order: updated, alreadyProcessed: false };
}

export async function confirmPersonalOrderById({ orderId, userId }) {
  if (!orderId || !userId) {
    return { ok: false, status: 400, error: "Order id is required" };
  }

  const supabase = getSupabaseAdmin();
  const { data: order } = await supabase
    .from("personal_payment_orders")
    .select("*")
    .eq("id", orderId)
    .eq("user_id", userId)
    .maybeSingle();

  if (!order) return { ok: false, status: 404, error: "Order not found" };

  if (order.status === "confirmed") {
    return { ok: true, order, alreadyProcessed: true };
  }

  if (!["pending", "verifying"].includes(order.status)) {
    return { ok: false, status: 409, error: `Order is already ${order.status}` };
  }

  const nowIso = new Date().toISOString();
  const { data, error } = await supabase
    .from("personal_payment_orders")
    .update({ status: "confirmed", confirmed_at: nowIso })
    .eq("id", orderId)
    .eq("user_id", userId)
    .in("status", ["pending", "verifying"])
    .select("*")
    .maybeSingle();

  if (error) {
    if (error.code === "23505") {
      return {
        ok: false,
        status: 409,
        error: "This UTR is already linked to another order",
      };
    }
    return { ok: false, status: 500, error: "Failed to confirm the order" };
  }

  if (!data) {
    return { ok: false, status: 409, error: "Order is no longer awaiting payment" };
  }

  return { ok: true, order: data, alreadyProcessed: false };
}

export async function handleGmailWebhook({ secret, body }) {
  if (!secret) {
    return {
      status: 401,
      body: { success: false, error: "Missing x-webhook-secret header" },
    };
  }

  const supabase = getSupabaseAdmin();
  const { data: config } = await supabase
    .from("user_upi_configs")
    .select("*")
    .eq("webhook_secret", secret)
    .maybeSingle();

  if (!config) {
    return { status: 401, body: { success: false, error: "Invalid webhook secret" } };
  }

  if (!config.is_active) {
    return {
      status: 403,
      body: { success: false, error: "Personal UPI receiving is inactive" },
    };
  }

  if (body?.test === true) {
    return {
      status: 200,
      body: {
        success: true,
        test: true,
        message: "Webhook secret is valid and ready to receive Gmail payment alerts.",
      },
    };
  }

  const { amount, utr } = parseGmailPayment(body || {});

  if (!amount) {
    return {
      status: 422,
      body: {
        success: false,
        error: "Could not parse a credited amount from the email",
      },
    };
  }

  const result = await confirmPersonalOrderByAmount({
    userId: config.user_id,
    amountPaise: Math.round(amount * 100),
    utr,
  });

  if (!result.ok) {
    return {
      status: result.status,
      body: {
        success: false,
        error: result.error,
        parsed: { amount, utr: utr || null },
      },
    };
  }

  return {
    status: 200,
    body: {
      success: true,
      matched: true,
      order_id: result.order.id,
      unique_amount: Number(result.order.unique_amount),
      status: result.order.status,
      utr: result.order.utr_or_ref,
    },
  };
}
