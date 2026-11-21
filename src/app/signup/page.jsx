import { redirect } from "next/navigation";
import SignupForm from "@/components/auth/SignupForm";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function SignupPage() {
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

  return <SignupForm />;
}
