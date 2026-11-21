import { redirect } from "next/navigation";
import LoginForm from "@/components/auth/LoginForm";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function LoginPage({ searchParams }) {
  let user = null;
  try {
    const supabase = createSupabaseServerClient();
    const {
      data: { user: currentUser },
    } = await supabase.auth.getUser();
    user = currentUser;
  } catch {
    // Render the form; Supabase env errors surface on submit.
  }

  if (user) redirect("/dashboard");

  return <LoginForm initialError={searchParams?.error || ""} />;
}
