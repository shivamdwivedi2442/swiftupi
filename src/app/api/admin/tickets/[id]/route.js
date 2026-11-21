import { NextResponse } from "next/server";
import { requireAdminContext } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function PATCH(request, { params }) {
  const context = await requireAdminContext();
  if (!context.ok) {
    return NextResponse.json({ error: context.error }, { status: context.status });
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const status = body.status;
  if (!["OPEN", "CLOSED"].includes(status)) {
    return NextResponse.json({ error: "Invalid ticket status" }, { status: 400 });
  }

  const { data, error } = await context.admin
    .from("support_tickets")
    .update({ status, updated_at: new Date().toISOString() })
    .eq("id", params.id)
    .select("*")
    .maybeSingle();

  if (error) {
    return NextResponse.json({ error: "Failed to update ticket" }, { status: 500 });
  }
  if (!data) {
    return NextResponse.json({ error: "Ticket not found" }, { status: 404 });
  }

  return NextResponse.json({ success: true, ticket: data });
}
