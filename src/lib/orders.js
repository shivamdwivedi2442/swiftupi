import { getSupabaseAdmin } from "./supabase/admin";
import { dispatchOrderWebhook } from "./webhooks";

export function toPublicOrder(order, merchant) {
  const personal = order.payment_mode === "personal";
  const upiId = personal
    ? merchant?.personal_upi_id || merchant?.upi_id || ""
    : merchant?.upi_id || "";

  return {
    id: order.id,
    order_id: order.order_id,
    amount: Number(order.amount),
    currency: order.currency || "INR",
    status: order.status,
    payment_mode: order.payment_mode || "business",
    utr: order.utr,
    upi_uri: order.upi_uri,
    expires_at: order.expires_at,
    paid_at: order.paid_at,
    customer_email: order.customer_email,
    redirect_url: order.redirect_url,
    callback_url: order.callback_url,
    metadata: order.metadata,
    created_at: order.created_at,
    merchant_name: merchant?.business_name || "Merchant",
    merchant_upi_id: upiId,
  };
}

export async function getOrderWithMerchant(orderId) {
  const supabase = getSupabaseAdmin();
  const { data: order } = await supabase
    .from("orders")
    .select("*")
    .eq("id", orderId)
    .maybeSingle();

  if (!order) return null;

  const { data: merchant } = await supabase
    .from("merchants")
    .select("*")
    .eq("id", order.merchant_id)
    .maybeSingle();

  if (!merchant) return null;
  return { order, merchant };
}

export async function expireOrderIfNeeded(order) {
  if (order.status !== "PENDING") return order;
  if (new Date(order.expires_at).getTime() > Date.now()) return order;

  const supabase = getSupabaseAdmin();
  const { data } = await supabase
    .from("orders")
    .update({ status: "EXPIRED" })
    .eq("id", order.id)
    .eq("status", "PENDING")
    .select("*")
    .maybeSingle();

  return data || { ...order, status: "EXPIRED" };
}

export async function approveOrder(orderId, utrOverride, options = {}) {
  const found = await getOrderWithMerchant(orderId);
  if (!found) return { ok: false, status: 404, error: "Order not found" };

  const { merchant } = found;
  let { order } = found;

  if (order.status === "PAID") {
    return { ok: true, order, merchant, alreadyProcessed: true, webhook: null };
  }

  if (order.status === "FAILED" || order.status === "EXPIRED") {
    return { ok: false, status: 409, error: `Order is already ${order.status}` };
  }

  const utr = String(utrOverride || order.utr || "").trim();
  if (!utr) {
    return { ok: false, status: 400, error: "UTR is required to approve this order" };
  }

  const requireTwelveDigitUtr = options.requireTwelveDigitUtr !== false;
  if (requireTwelveDigitUtr && utr !== (order.utr || "") && !/^\d{12}$/.test(utr)) {
    return { ok: false, status: 400, error: "UTR must be exactly 12 digits" };
  }

  const supabase = getSupabaseAdmin();
  const now = new Date().toISOString();
  const { data, error } = await supabase
    .from("orders")
    .update({
      status: "PAID",
      utr,
      paid_at: now,
      utr_submitted_at: order.utr_submitted_at || now,
    })
    .eq("id", orderId)
    .eq("status", "PENDING")
    .select("*")
    .maybeSingle();

  if (error) {
    if (error.code === "23505") {
      return { ok: false, status: 409, error: "This UTR has already been used" };
    }
    return { ok: false, status: 500, error: "Failed to update order" };
  }

  if (!data) {
    const refreshed = await getOrderWithMerchant(orderId);
    if (refreshed?.order.status === "PAID") {
      return {
        ok: true,
        order: refreshed.order,
        merchant: refreshed.merchant,
        alreadyProcessed: true,
        webhook: null,
      };
    }
    return { ok: false, status: 409, error: "Order is no longer pending" };
  }

  order = data;
  const webhook = await dispatchOrderWebhook(order, merchant);
  return { ok: true, order, merchant, alreadyProcessed: false, webhook };
}

export async function rejectOrder(orderId) {
  const found = await getOrderWithMerchant(orderId);
  if (!found) return { ok: false, status: 404, error: "Order not found" };

  const { merchant, order: current } = found;

  if (current.status === "FAILED") {
    return { ok: true, order: current, merchant, alreadyProcessed: true, webhook: null };
  }
  if (current.status !== "PENDING") {
    return { ok: false, status: 409, error: `Order is already ${current.status}` };
  }

  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from("orders")
    .update({ status: "FAILED" })
    .eq("id", orderId)
    .eq("status", "PENDING")
    .select("*")
    .maybeSingle();

  if (error) return { ok: false, status: 500, error: "Failed to update order" };
  if (!data) return { ok: false, status: 409, error: "Order is no longer pending" };

  const order = data;
  const webhook = await dispatchOrderWebhook(order, merchant);
  return { ok: true, order, merchant, alreadyProcessed: false, webhook };
}

export async function submitUtr(order, utr) {
  if (order.status === "PAID") return { ok: true, order };
  if (order.status !== "PENDING") {
    return { ok: false, status: 409, error: `Order is ${order.status}` };
  }
  if (new Date(order.expires_at).getTime() <= Date.now()) {
    return { ok: false, status: 409, error: "Order has expired" };
  }
  if (!/^\d{12}$/.test(utr)) {
    return { ok: false, status: 400, error: "UTR must be exactly 12 digits" };
  }
  if (order.utr && order.utr !== utr) {
    return {
      ok: false,
      status: 409,
      error: "A different UTR has already been submitted for this order",
    };
  }

  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from("orders")
    .update({ utr, utr_submitted_at: new Date().toISOString() })
    .eq("id", order.id)
    .eq("status", "PENDING")
    .select("*")
    .maybeSingle();

  if (error) {
    if (error.code === "23505") {
      return { ok: false, status: 409, error: "This UTR has already been used" };
    }
    return { ok: false, status: 500, error: "Failed to submit UTR" };
  }
  if (!data) return { ok: false, status: 409, error: "Order is no longer pending" };

  return { ok: true, order: data };
}
