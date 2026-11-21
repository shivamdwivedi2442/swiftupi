import { NextResponse } from "next/server";
import { PROFILE_ROLES, requireSuperAdminContext } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function PATCH(request, { params }) {
  const context = await requireSuperAdminContext();
  if (!context.ok) {
    return NextResponse.json({ error: context.error }, { status: context.status });
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const updates = {};

  if (body.allow_personal_upi !== undefined) {
    updates.allow_personal_upi = Boolean(body.allow_personal_upi);
  }
  if (body.is_suspended !== undefined) {
    updates.is_suspended = Boolean(body.is_suspended);
  }
  if (body.role !== undefined) {
    if (!PROFILE_ROLES.includes(body.role)) {
      return NextResponse.json({ error: "Invalid role" }, { status: 400 });
    }
    updates.role = body.role;
  }

  if (Object.keys(updates).length === 0) {
    return NextResponse.json({ error: "No fields to update" }, { status: 400 });
  }

  if (params.id === context.user.id) {
    if (updates.is_suspended === true) {
      return NextResponse.json({ error: "You cannot suspend your own account" }, { status: 400 });
    }
    if (updates.role && updates.role !== "super_admin") {
      return NextResponse.json({ error: "You cannot demote your own account" }, { status: 400 });
    }
  }

  const admin = context.admin;
  const { data: profile, error } = await admin
    .from("profiles")
    .update(updates)
    .eq("id", params.id)
    .select("*")
    .maybeSingle();

  if (error) {
    return NextResponse.json({ error: "Failed to update user" }, { status: 500 });
  }
  if (!profile) {
    return NextResponse.json({ error: "User not found" }, { status: 404 });
  }

  if (updates.allow_personal_upi === false) {
    await admin
      .from("merchants")
      .update({ upi_mode: "business" })
      .eq("user_id", params.id);
  }

  const { data: merchant } = await admin
    .from("merchants")
    .select("*")
    .eq("user_id", params.id)
    .maybeSingle();

  return NextResponse.json({ success: true, profile, merchant });
}
