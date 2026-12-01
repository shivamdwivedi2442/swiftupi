import { redirect } from "next/navigation";
import PersonalSetupDashboard from "@/components/dashboard/PersonalSetupDashboard";
import VerifyOtpScreen from "@/components/auth/VerifyOtpScreen";
import { ensureProfile, getAuthContext } from "@/lib/auth";
import { cleanupExpiredPersonalOrders } from "@/lib/personal";

export const dynamic = "force-dynamic";

export default async function PersonalSetupPage() {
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
    redirect("/dashboard");
  }

  const admin = context.admin;
  await cleanupExpiredPersonalOrders(context.user.id);

  const [{ data: config }, { data: orders }] = await Promise.all([
    admin
      .from("user_upi_configs")
      .select("*")
      .eq("user_id", context.user.id)
      .maybeSingle(),
    admin
      .from("personal_payment_orders")
      .select("*")
      .eq("user_id", context.user.id)
      .order("created_at", { ascending: false })
      .limit(100),
  ]);

  return (
    <PersonalSetupDashboard
      profile={profile}
      initialConfig={config || null}
      initialOrders={orders || []}
    />
  );
}
