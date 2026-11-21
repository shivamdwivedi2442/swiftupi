import { NextResponse } from "next/server";
import { requireUserContext } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request, { params }) {
  const context = await requireUserContext();
  if (!context.ok) {
    return NextResponse.json({ error: context.error }, { status: context.status });
  }

  const { data: ticket } = await context.admin
    .from("support_tickets")
    .select("*")
    .eq("id", params.id)
    .eq("user_id", context.user.id)
    .maybeSingle();

  if (!ticket) {
    return NextResponse.json({ error: "Ticket not found" }, { status: 404 });
  }
  if (ticket.status === "CLOSED") {
    return NextResponse.json({ error: "This ticket is closed" }, { status: 409 });
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const message = String(body.message || "").trim();
  if (message.length < 1) {
    return NextResponse.json({ error: "Message cannot be empty" }, { status: 400 });
  }

  const { data: inserted, error } = await context.admin
    .from("support_ticket_messages")
    .insert({
      ticket_id: ticket.id,
      author_id: context.user.id,
      author_role: context.profile?.role || "user",
      body: message,
    })
    .select("*")
    .maybeSingle();

  if (error) {
    return NextResponse.json({ error: "Failed to send message" }, { status: 500 });
  }

  await context.admin
    .from("support_tickets")
    .update({ updated_at: new Date().toISOString() })
    .eq("id", ticket.id);

  return NextResponse.json({ success: true, message: inserted }, { status: 201 });
}
