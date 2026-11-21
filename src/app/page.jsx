import Link from "next/link";
import { ArrowRight, Code2, CreditCard, ShieldCheck, Smartphone, Zap } from "lucide-react";
import Navbar from "@/components/Navbar";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

async function getViewer() {
  try {
    const supabase = createSupabaseServerClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return { user: null, profile: null };

    const { data: profile } = await supabase
      .from("profiles")
      .select("id, email, full_name, role")
      .eq("id", user.id)
      .maybeSingle();

    return {
      user: { id: user.id, email: user.email },
      profile: profile || null,
    };
  } catch {
    return { user: null, profile: null };
  }
}

export default async function HomePage() {
  const { user, profile } = await getViewer();

  return (
    <div className="relative min-h-screen overflow-hidden">
      <div className="grid-fade pointer-events-none absolute inset-0 -z-20" />
      <div className="pointer-events-none absolute left-1/2 top-0 -z-10 h-96 w-full max-w-4xl -translate-x-1/2 rounded-full bg-primary/10 blur-[120px]" />

      <Navbar user={user} profile={profile} />

      <main className="mx-auto flex w-full max-w-6xl flex-col items-center px-6 pb-24 pt-20 text-center">
        <span className="mb-6 inline-flex items-center rounded-full bg-primary/10 px-3 py-1 text-sm font-medium text-primary">
          <Zap size={14} className="mr-2" /> Botnoob-compatible API. 100% UPI-native.
        </span>

        <h1 className="max-w-3xl bg-gradient-to-r from-text via-text to-muted bg-clip-text text-5xl font-bold tracking-tight text-transparent md:text-7xl">
          UPI Payments for Modern Developers
        </h1>
        <p className="mt-6 max-w-2xl text-lg text-muted">
          SwiftUPI provides instant HMAC-SHA256 signed webhooks, hosted UPI checkout, and a
          developer-first multi-merchant API backed by Supabase. Deploy to Vercel in minutes.
        </p>

        <div className="mt-10 flex flex-col gap-4 sm:flex-row">
          {user ? (
            <>
              <Link
                href="/dashboard"
                className="flex items-center justify-center rounded-xl bg-primary px-8 py-4 font-bold text-background transition-all hover:scale-105 emerald-glow"
              >
                Go to dashboard <ArrowRight size={18} className="ml-2" />
              </Link>
              <Link
                href="/dashboard"
                className="flex items-center justify-center rounded-xl border border-border bg-card px-8 py-4 font-bold text-text transition-all hover:bg-border"
              >
                Open support tickets
              </Link>
            </>
          ) : (
            <>
              <Link
                href="/signup"
                className="flex items-center justify-center rounded-xl bg-primary px-8 py-4 font-bold text-background transition-all hover:scale-105 emerald-glow"
              >
                Start for free <ArrowRight size={18} className="ml-2" />
              </Link>
              <Link
                href="/login"
                className="flex items-center justify-center rounded-xl border border-border bg-card px-8 py-4 font-bold text-text transition-all hover:bg-border"
              >
                Merchant login
              </Link>
            </>
          )}
        </div>

        <div className="mt-24 grid w-full max-w-5xl grid-cols-1 gap-6 md:grid-cols-3">
          <FeatureCard
            icon={<ShieldCheck className="text-primary" />}
            title="Signed Webhooks"
            description="Every payment fires an HMAC-SHA256 signature over the exact JSON payload."
          />
          <FeatureCard
            icon={<Smartphone className="text-secondary" />}
            title="Hosted Checkout"
            description="Dynamic UPI QR, one-tap intents, countdown timer, and 12-digit UTR capture."
          />
          <FeatureCard
            icon={<CreditCard className="text-primary" />}
            title="Multi-Merchant by Design"
            description="Supabase Auth workspaces, per-merchant API keys, webhook logs, and support."
          />
        </div>

        <section
          id="api"
          className="mt-24 w-full max-w-4xl rounded-3xl border border-border bg-card/70 p-8 text-left"
        >
          <div className="mb-6 flex items-center gap-3">
            <Code2 className="text-primary" size={22} />
            <h2 className="text-2xl font-bold">Botnoob API contract</h2>
          </div>
          <div className="space-y-4 text-sm text-muted">
            <ApiRow method="POST" path="/api/v1/orders/create" note="x-api-key + x-api-secret" />
            <ApiRow method="GET" path="/api/v1/orders/{payment_id}" note="Order details" />
            <ApiRow method="GET" path="/api/v1/orders/{payment_id}/status" note="Polling endpoint" />
            <ApiRow method="GET" path="/pay/{payment_id}" note="Hosted checkout page" />
            <ApiRow method="GET" path="/checkout/{payment_id}" note="Checkout alias" />
            <ApiRow
              method="POST"
              path="/api/v1/webhooks/bank-sms"
              note="x-bank-sms-secret protected UTR auto-approval"
            />
          </div>
          <pre className="mt-8 overflow-x-auto rounded-2xl border border-border bg-background p-5 text-xs leading-relaxed text-emerald-400/90">
{`curl -X POST https://your-app.vercel.app/api/v1/orders/create \\
  -H "Content-Type: application/json" \\
  -H "x-api-key: sk_..." \\
  -H "x-api-secret: ..." \\
  -d '{"amount":499,"order_id":"ORD-1001","callback_url":"https://new.tg"}'`}
          </pre>
        </section>
      </main>

      <footer className="border-t border-border py-8 text-center text-xs text-muted">
        SwiftUPI | Next.js App Router + Supabase | Optimized for Vercel
      </footer>
    </div>
  );
}

function FeatureCard({ icon, title, description }) {
  return (
    <div className="rounded-2xl border border-border bg-card p-6 text-left transition-colors hover:border-primary/30">
      <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl border border-border bg-background">
        {icon}
      </div>
      <h3 className="mb-2 text-xl font-bold">{title}</h3>
      <p className="text-sm leading-relaxed text-muted">{description}</p>
    </div>
  );
}

function ApiRow({ method, path, note }) {
  return (
    <div className="flex flex-col gap-1 rounded-xl border border-border bg-background/60 px-4 py-3 sm:flex-row sm:items-center sm:gap-3">
      <span className="w-14 shrink-0 font-mono text-[11px] font-bold text-primary">{method}</span>
      <span className="flex-1 font-mono text-xs text-text">{path}</span>
      <span className="text-[11px] text-muted">{note}</span>
    </div>
  );
}
