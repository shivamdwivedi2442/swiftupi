import crypto from "node:crypto";
import { createSupabaseServerClient } from "./supabase/server";
import { getSupabaseAdmin } from "./supabase/admin";

export function safeEqual(left, right) {
  const a = Buffer.from(String(left ?? ""));
  const b = Buffer.from(String(right ?? ""));
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function generateApiCredentials() {
  return {
    apiKey: `sk_${crypto.randomBytes(16).toString("hex")}`,
    apiSecret: crypto.randomBytes(32).toString("hex"),
    webhookSecret: crypto.randomBytes(32).toString("hex"),
    smsWebhookSecret: crypto.randomBytes(24).toString("hex"),
  };
}

function isSuspended(profile) {
  return Boolean(profile && profile.is_suspended);
}

export async function ensureProfile(user) {
  if (!user?.id) return null;

  const admin = getSupabaseAdmin();
  const { data: existing } = await admin
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .maybeSingle();

  if (existing) return existing;

  const email = String(user.email || "").trim().toLowerCase();
  const fullName =
    user.user_metadata?.full_name ||
    user.user_metadata?.name ||
    (email ? email.split("@")[0] : "");

  const { data, error } = await admin
    .from("profiles")
    .upsert(
      {
        id: user.id,
        email,
        full_name: fullName,
        role: "user",
        allow_personal_upi: false,
        is_suspended: false,
      },
      { onConflict: "id" },
    )
    .select("*")
    .maybeSingle();

  if (error) return null;
  return data;
}

export async function authenticateApiKey(request) {
  const apiKey = request.headers.get("x-api-key");
  const apiSecret = request.headers.get("x-api-secret");

  if (!apiKey || !apiSecret) {
    return { ok: false, status: 401, error: "Missing API Key or Secret" };
  }

  if (!apiKey.startsWith("sk_")) {
    return { ok: false, status: 401, error: "Invalid API Key" };
  }

  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from("merchants")
    .select("*")
    .eq("api_key", apiKey)
    .eq("is_active", true)
    .maybeSingle();

  if (error || !data || !data.api_secret || !safeEqual(apiSecret, data.api_secret)) {
    return { ok: false, status: 401, error: "Invalid API Key" };
  }

  let profile = null;
  if (data.user_id) {
    const { data: profileData } = await supabase
      .from("profiles")
      .select("*")
      .eq("id", data.user_id)
      .maybeSingle();
    profile = profileData;
  }

  if (isSuspended(profile)) {
    return { ok: false, status: 403, error: "Merchant account is suspended" };
  }

  return { ok: true, merchant: data, profile };
}

export async function getAuthContext() {
  const supabase = createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return null;

  const admin = getSupabaseAdmin();
  const [{ data: profile }, { data: merchant }] = await Promise.all([
    admin.from("profiles").select("*").eq("id", user.id).maybeSingle(),
    admin.from("merchants").select("*").eq("user_id", user.id).maybeSingle(),
  ]);

  return { user, profile, merchant, supabase, admin };
}

export async function requireMerchantContext() {
  const context = await getAuthContext();
  if (!context?.user) return { ok: false, status: 401, error: "Unauthorized" };
  if (context.profile?.is_suspended === true) {
    return { ok: false, status: 403, error: "Your account is suspended" };
  }
  if (!context.profile) {
    return { ok: false, status: 403, error: "Your profile is not provisioned" };
  }
  if (!context.merchant) {
    return { ok: false, status: 404, error: "Merchant workspace is not provisioned" };
  }
  return { ok: true, ...context };
}

export const STAFF_ROLES = ["employee", "super_admin"];
export const PROFILE_ROLES = ["user", "employee", "super_admin"];

export function isStaffRole(role) {
  return STAFF_ROLES.includes(role);
}

export async function requireUserContext() {
  const context = await getAuthContext();
  if (!context?.user) return { ok: false, status: 401, error: "Unauthorized" };
  if (context.profile?.is_suspended === true) {
    return { ok: false, status: 403, error: "Your account is suspended" };
  }
  if (!context.profile) {
    return { ok: false, status: 403, error: "Your profile is not provisioned" };
  }
  return { ok: true, ...context };
}

export async function requireAdminContext() {
  const context = await getAuthContext();
  if (!context?.user) return { ok: false, status: 401, error: "Unauthorized" };
  if (
    !context.profile ||
    !isStaffRole(context.profile.role) ||
    context.profile.is_suspended
  ) {
    return { ok: false, status: 403, error: "Support staff access required" };
  }
  return { ok: true, ...context };
}

export async function requireSuperAdminContext() {
  const context = await getAuthContext();
  if (!context?.user) return { ok: false, status: 401, error: "Unauthorized" };
  if (
    !context.profile ||
    context.profile.role !== "super_admin" ||
    context.profile.is_suspended
  ) {
    return { ok: false, status: 403, error: "Super admin access required" };
  }
  return { ok: true, ...context };
}

export async function promoteConfiguredAdmins() {
  const configured = (process.env.SUPER_ADMIN_EMAILS || "")
    .split(",")
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean);

  if (configured.length === 0) return;

  const admin = getSupabaseAdmin();
  await admin
    .from("profiles")
    .update({ role: "super_admin" })
    .in("email", configured)
    .neq("role", "super_admin");
}
