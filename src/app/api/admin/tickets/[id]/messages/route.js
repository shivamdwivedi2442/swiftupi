import { NextResponse } from "next/server";
import { requireAdminContext } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request, { params }) {
  const context = await requireAdminContext();
  if (!context.ok) {
    return NextResponse.json({ error: context.error }, { status: context.status });
  }

  const { data: ticket } = await context.admin
    .from("support_tickets")
    .select("*")
    .eq("id", params.id)
    .maybeSingle();

  if (!ticket) {
    return NextResponse.json({ error: "Ticket not found" }, { status: 404 });
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const message = String(body.message || "").trim();
  if (!message) {
    return NextResponse.json({ error: "Message cannot be empty" }, { status: 400 });
  }

  const { data, error } = await context.admin
    .from("support_ticket_messages")
    .insert({
      ticket_id: ticket.id,
      author_id: context.user.id,
      author_role: context.profile?.role || "super_admin",
      body: message,
    })
    .select("*")
    .maybeSingle();

  if (error) {
    return NextResponse.json({ error: "Failed to send reply" }, { status: 500 });
  }

  await context.admin
    .from("support_tickets")
    .update({ updated_at: new Date().toISOString() })
    .eq("id", ticket.id);

  return NextResponse.json({ success: true, message: data }, { status: 201 });
}
