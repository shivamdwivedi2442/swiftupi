import { NextResponse } from "next/server";
import { requireUserContext } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const context = await requireUserContext();
  if (!context.ok) {
    return NextResponse.json({ error: context.error }, { status: context.status });
  }

  const admin = context.admin;
  const { data: tickets, error } = await admin
    .from("support_tickets")
    .select("*")
    .eq("user_id", context.user.id)
    .order("updated_at", { ascending: false });

  if (error) {
    return NextResponse.json({ error: "Failed to load tickets" }, { status: 500 });
  }

  const ids = (tickets || []).map((ticket) => ticket.id);
  let messages = [];
  if (ids.length > 0) {
    const { data } = await admin
      .from("support_ticket_messages")
      .select("*")
      .in("ticket_id", ids)
      .order("created_at", { ascending: true });
    messages = data || [];
  }

  return NextResponse.json({ tickets: tickets || [], messages });
}

export async function POST(request) {
  const context = await requireUserContext();
  if (!context.ok) {
    return NextResponse.json({ error: context.error }, { status: context.status });
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const subject = String(body.subject || "").trim();
  const message = String(body.message || "").trim();

  if (subject.length < 3) {
    return NextResponse.json({ error: "Subject is too short" }, { status: 400 });
  }
  if (message.length < 5) {
    return NextResponse.json({ error: "Describe your issue in a little more detail" }, { status: 400 });
  }

  const admin = context.admin;
  const { data: ticket, error } = await admin
    .from("support_tickets")
    .insert({
      user_id: context.user.id,
      merchant_id: context.merchant?.id || null,
      subject,
      message,
      status: "OPEN",
    })
    .select("*")
    .maybeSingle();

  if (error || !ticket) {
    return NextResponse.json({ error: "Failed to create ticket" }, { status: 500 });
  }

  await admin.from("support_ticket_messages").insert({
    ticket_id: ticket.id,
    author_id: context.user.id,
    author_role: context.profile?.role || "user",
    body: message,
  });

  return NextResponse.json({ success: true, ticket }, { status: 201 });
}
