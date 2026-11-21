import { approveOrder } from "./orders";
import { getSupabaseAdmin } from "./supabase/admin";

export function parseUtr(text) {
  if (!text) return null;

  const labelled =
    /(?:UTR|Ref(?:erence)?(?:\s*(?:No|Number))?|Txn(?:\s*ID)?|Transaction\s*(?:ID|No))\D{0,20}(\d{12})/i.exec(
      text,
    );
  if (labelled?.[1]) return labelled[1];

  const generic = /(?:^|\D)(\d{12})(?:\D|$)/.exec(text);
  return generic?.[1] || null;
}

export function parseAmount(text) {
  if (!text) return null;

  const patterns = [
    /(?:₹|Rs\.?|INR)\s*([0-9][0-9,]*(?:\.[0-9]{1,2})?)/i,
    /([0-9][0-9,]*(?:\.[0-9]{1,2})?)\s*(?:INR|Rs\.?)/i,
    /(?:credited|received|deposited|paid)[^\d]{0,30}([0-9][0-9,]*(?:\.[0-9]{1,2})?)/i,
  ];

  for (const pattern of patterns) {
    const match = pattern.exec(text);
    if (match?.[1]) {
      const value = Number(match[1].replace(/,/g, ""));
      if (Number.isFinite(value) && value > 0) return value;
    }
  }

  return null;
}

export function normalizeAmount(value) {
  if (value === undefined || value === null || value === "") return null;
  const parsed = Number(String(value).replace(/[^0-9.]/g, ""));
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

function webhookSummary(webhook) {
  if (!webhook) return null;
  return {
    delivered: webhook.delivered,
    response_code: webhook.responseCode,
    error: webhook.error,
  };
}

export async function processSmsCredit({ merchantId = null, text = "", utr, amount }) {
  const parsedUtr = (utr ? String(utr) : text ? parseUtr(text) : "").replace(/\s+/g, "") || null;
  const parsedAmount = normalizeAmount(amount) || (text ? parseAmount(text) : null);

  if (!parsedUtr && !parsedAmount) {
    return {
      ok: false,
      httpStatus: 422,
      body: {
        success: false,
        error: "Could not parse a UTR or amount from the bank SMS",
        parsed: { utr: null, amount: null },
      },
    };
  }

  const supabase = getSupabaseAdmin();

  if (parsedUtr) {
    let query = supabase.from("orders").select("*").eq("utr", parsedUtr);
    if (merchantId) query = query.eq("merchant_id", merchantId);
    const { data: direct } = await query.maybeSingle();

    if (direct) {
      if (direct.status === "PAID") {
        return {
          ok: true,
          httpStatus: 200,
          body: {
            success: true,
            matched: true,
            already_processed: true,
            payment_id: direct.id,
            order_id: direct.order_id,
            status: direct.status,
            utr: parsedUtr,
          },
        };
      }

      if (direct.status !== "PENDING") {
        return {
          ok: false,
          httpStatus: 409,
          body: {
            success: false,
            error: `UTR belongs to an order that is ${direct.status}`,
            parsed: { utr: parsedUtr, amount: parsedAmount },
          },
        };
      }

      const result = await approveOrder(direct.id, parsedUtr);
      if (!result.ok) {
        return {
          ok: false,
          httpStatus: result.status,
          body: { success: false, error: result.error, parsed: { utr: parsedUtr, amount: parsedAmount } },
        };
      }

      return {
        ok: true,
        httpStatus: 200,
        body: {
          success: true,
          matched: true,
          already_processed: result.alreadyProcessed,
          payment_id: result.order.id,
          order_id: result.order.order_id,
          amount: Number(result.order.amount),
          status: result.order.status,
          utr: parsedUtr,
          webhook: webhookSummary(result.webhook),
        },
      };
    }
  }

  if (!parsedUtr) {
    return {
      ok: false,
      httpStatus: 422,
      body: {
        success: false,
        error: "A 12-digit UTR is required to approve an order",
        parsed: { utr: null, amount: parsedAmount },
      },
    };
  }

  if (!parsedAmount) {
    return {
      ok: false,
      httpStatus: 404,
      body: {
        success: false,
        error: "No pending order matches this UTR",
        parsed: { utr: parsedUtr, amount: null },
      },
    };
  }

  let candidatesQuery = supabase
    .from("orders")
    .select("*")
    .eq("status", "PENDING")
    .eq("amount", parsedAmount)
    .is("utr", null)
    .order("created_at", { ascending: true })
    .limit(5);

  if (merchantId) candidatesQuery = candidatesQuery.eq("merchant_id", merchantId);

  const { data: candidates } = await candidatesQuery;

  if (!candidates || candidates.length === 0) {
    return {
      ok: false,
      httpStatus: 404,
      body: {
        success: false,
        error: "No matching pending order found",
        parsed: { utr: parsedUtr, amount: parsedAmount },
      },
    };
  }

  if (candidates.length > 1) {
    return {
      ok: false,
      httpStatus: 409,
      body: {
        success: false,
        error: "Multiple pending orders match this amount; include the UTR or approve manually",
        parsed: { utr: parsedUtr, amount: parsedAmount },
        candidates: candidates.map((candidate) => ({
          payment_id: candidate.id,
          order_id: candidate.order_id,
          amount: Number(candidate.amount),
        })),
      },
    };
  }

  const result = await approveOrder(candidates[0].id, parsedUtr);
  if (!result.ok) {
    return {
      ok: false,
      httpStatus: result.status,
      body: { success: false, error: result.error, parsed: { utr: parsedUtr, amount: parsedAmount } },
    };
  }

  return {
    ok: true,
    httpStatus: 200,
    body: {
      success: true,
      matched: true,
      already_processed: result.alreadyProcessed,
      payment_id: result.order.id,
      order_id: result.order.order_id,
      amount: Number(result.order.amount),
      status: result.order.status,
      utr: parsedUtr,
      webhook: webhookSummary(result.webhook),
    },
  };
}
