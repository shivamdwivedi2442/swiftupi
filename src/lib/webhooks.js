import crypto from "node:crypto";
import { getSupabaseAdmin } from "./supabase/admin";

function effectiveSecret(merchant) {
  return merchant.webhook_secret || process.env.WEBHOOK_SECRET || "";
}

export function signWebhookBody(body, secret) {
  return crypto.createHmac("sha256", secret).update(body).digest("hex");
}

function truncate(value, max = 4000) {
  return value.length > max ? `${value.slice(0, max)}...` : value;
}

export async function dispatchOrderWebhook(order, merchant) {
  const supabase = getSupabaseAdmin();
  const event = order.status === "PAID" ? "payment.paid" : "payment.failed";
  const payload = {
    payment_id: order.id,
    order_id: order.order_id,
    amount: Number(order.amount),
    status: order.status === "PAID" ? "PAID" : "FAILED",
    utr: order.utr,
    paid_at: order.paid_at || new Date().toISOString(),
  };
  const body = JSON.stringify(payload);
  const targetUrl = merchant.webhook_url;

  const log = async (entry) => {
    await supabase.from("webhook_logs").insert({
      order_id: order.id,
      merchant_id: merchant.id,
      event,
      target_url: targetUrl,
      payload,
      response_code: entry.responseCode ?? null,
      response_body: entry.responseBody ?? null,
      status: entry.status,
      attempt: 1,
    });
  };

  if (!targetUrl) {
    await log({ status: "SKIPPED", responseBody: "Merchant has no webhook_url" });
    return {
      delivered: false,
      skipped: true,
      responseCode: null,
      responseBody: "Merchant has no webhook_url",
      error: null,
    };
  }

  const secret = effectiveSecret(merchant);
  if (!secret) {
    await log({ status: "FAILED", responseBody: "Webhook secret is not configured" });
    return {
      delivered: false,
      skipped: false,
      responseCode: null,
      responseBody: null,
      error: "Webhook secret is not configured",
    };
  }

  const signature = signWebhookBody(body, secret);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);

  try {
    const response = await fetch(targetUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-SwiftUPI-Signature": signature,
        "X-SwiftUPI-Event": event,
      },
      body,
      signal: controller.signal,
    });

    const responseText = truncate(await response.text().catch(() => ""));
    const delivered = response.ok;
    await log({
      status: delivered ? "SUCCESS" : "FAILED",
      responseCode: response.status,
      responseBody: responseText,
    });

    return {
      delivered,
      skipped: false,
      responseCode: response.status,
      responseBody: responseText,
      error: delivered ? null : `Webhook returned HTTP ${response.status}`,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Webhook delivery failed";
    await log({ status: "FAILED", responseBody: message });
    return {
      delivered: false,
      skipped: false,
      responseCode: null,
      responseBody: null,
      error: message,
    };
  } finally {
    clearTimeout(timeout);
  }
}
