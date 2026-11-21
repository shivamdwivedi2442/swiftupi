import { redirect } from "next/navigation";
import SuperAdminDashboard from "@/components/admin/SuperAdminDashboard";
import { getAuthContext, isStaffRole } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const context = await getAuthContext();

  if (!context?.user) redirect("/login");
  if (
    !context.profile ||
    !isStaffRole(context.profile.role) ||
    context.profile.is_suspended
  ) {
    redirect("/dashboard");
  }

  const admin = context.admin;

  const [
    { data: users },
    { data: merchants },
    { data: orders },
    { data: logs },
    { data: tickets },
    { data: messages },
  ] = await Promise.all([
    admin.from("profiles").select("*").order("created_at", { ascending: false }),
    admin.from("merchants").select("*").order("created_at", { ascending: true }),
    admin.from("orders").select("*").order("created_at", { ascending: false }).limit(500),
    admin.from("webhook_logs").select("*").order("created_at", { ascending: false }).limit(300),
    admin.from("support_tickets").select("*").order("updated_at", { ascending: false }),
    admin
      .from("support_ticket_messages")
      .select("*")
      .order("created_at", { ascending: true })
      .limit(2000),
  ]);

  return (
    <SuperAdminDashboard
      profile={context.profile}
      initialUsers={users || []}
      initialMerchants={merchants || []}
      initialOrders={orders || []}
      initialLogs={logs || []}
      initialTickets={tickets || []}
      initialMessages={messages || []}
    />
  );
}
