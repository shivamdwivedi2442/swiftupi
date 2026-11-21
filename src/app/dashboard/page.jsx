import { redirect } from "next/navigation";
import MerchantDashboard from "@/components/dashboard/MerchantDashboard";
import VerifyOtpScreen from "@/components/auth/VerifyOtpScreen";
import { ensureProfile, getAuthContext } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const context = await getAuthContext();

  if (!context?.user) redirect("/login");

  if (!context.user.email_confirmed_at) {
    return <VerifyOtpScreen email={context.user.email} />;
  }

  let profile = context.profile;
  if (!profile) {
    profile = await ensureProfile(context.user);
  }

  if (profile?.is_suspended === true) {
    return <MerchantDashboard blocked profile={profile} />;
  }

  const admin = context.admin;
  const merchantId = context.merchant?.id || null;

  const [{ data: orders }, { data: logs }, { data: tickets }] = await Promise.all([
    merchantId
      ? admin
          .from("orders")
          .select("*")
          .eq("merchant_id", merchantId)
          .order("created_at", { ascending: false })
          .limit(300)
      : Promise.resolve({ data: [] }),
    merchantId
      ? admin
          .from("webhook_logs")
          .select("*")
          .eq("merchant_id", merchantId)
          .order("created_at", { ascending: false })
          .limit(150)
      : Promise.resolve({ data: [] }),
    admin
      .from("support_tickets")
      .select("*")
      .eq("user_id", context.user.id)
      .order("updated_at", { ascending: false }),
  ]);

  const ticketIds = (tickets || []).map((ticket) => ticket.id);
  let messages = [];
  if (ticketIds.length > 0) {
    const { data } = await admin
      .from("support_ticket_messages")
      .select("*")
      .in("ticket_id", ticketIds)
      .order("created_at", { ascending: true });
    messages = data || [];
  }

  return (
    <MerchantDashboard
      profile={profile}
      merchant={context.merchant || null}
      initialOrders={orders || []}
      initialLogs={logs || []}
      initialTickets={tickets || []}
      initialMessages={messages}
    />
  );
}
