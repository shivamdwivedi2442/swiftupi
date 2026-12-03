"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  Loader2,
  Mail,
  QrCode,
  RefreshCcw,
  ShieldCheck,
  Smartphone,
  Webhook,
  XCircle,
  Zap,
} from "lucide-react";
import { buildAppsScriptTemplate } from "@/lib/appsScript";

const statusStyles = {
  confirmed: "border-emerald-500/20 bg-emerald-500/10 text-emerald-400",
  rejected: "border-red-500/20 bg-red-500/10 text-red-400",
  expired: "border-zinc-500/20 bg-zinc-500/10 text-zinc-400",
  pending: "border-orange-500/20 bg-orange-500/10 text-orange-400",
  verifying: "border-sky-500/20 bg-sky-500/10 text-sky-400",
};

function money(value) {
  return `₹${Number(value || 0).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function resolveOrigin() {
  if (process.env.NEXT_PUBLIC_APP_URL) {
    return process.env.NEXT_PUBLIC_APP_URL.replace(/\/+$/, "");
  }
  if (typeof window !== "undefined") return window.location.origin;
  return "";
}

export default function PersonalSetupDashboard({
  profile,
  initialConfig = null,
  initialOrders = [],
}) {
  const [config, setConfig] = useState(initialConfig);
  const [orders, setOrders] = useState(initialOrders);
  const [form, setForm] = useState({
    upi_id: initialConfig?.upi_id || "",
    payee_name: initialConfig?.payee_name || profile?.full_name || "",
  });
  const [amount, setAmount] = useState("100");
  const [paymentLink, setPaymentLink] = useState(null);
  const [origin, setOrigin] = useState(resolveOrigin());
  const [busy, setBusy] = useState("");
  const [copied, setCopied] = useState("");
  const [message, setMessage] = useState(null);

  const webhookUrl = `${origin}/api/webhooks/gmail-payment`;
  const script = useMemo(
    () =>
      buildAppsScriptTemplate({
        webhookUrl,
        webhookSecret: config?.webhook_secret || "",
      }),
    [webhookUrl, config?.webhook_secret],
  );

  const pendingCount = orders.filter(
    (order) => order.status === "pending" || order.status === "verifying",
  ).length;
  const confirmedCount = orders.filter((order) => order.status === "confirmed").length;

  useEffect(() => {
    if (origin) return;
    setOrigin(resolveOrigin());
  }, [origin]);

  useEffect(() => {
    setConfig(initialConfig);
    setForm({
      upi_id: initialConfig?.upi_id || "",
      payee_name: initialConfig?.payee_name || profile?.full_name || "",
    });
  }, [initialConfig, profile?.full_name]);

  useEffect(() => {
    setOrders(initialOrders);
  }, [initialOrders]);

  useEffect(() => {
    const timer = setInterval(async () => {
      try {
        const response = await fetch("/api/personal/orders", { cache: "no-store" });
        if (!response.ok) return;
        const data = await response.json();
        if (Array.isArray(data.orders)) setOrders(data.orders);
      } catch {
        // Ignore transient polling failures.
      }
    }, 10000);
    return () => clearInterval(timer);
  }, []);

  const notify = (type, text) => {
    setMessage({ type, text });
    window.setTimeout(() => setMessage(null), 6000);
  };

  const copy = async (value, key) => {
    try {
      await navigator.clipboard.writeText(String(value || ""));
      setCopied(key);
      window.setTimeout(() => setCopied(""), 1600);
    } catch {
      notify("error", "Could not copy to clipboard");
    }
  };

  const loadOrders = async () => {
    try {
      const response = await fetch("/api/personal/orders", { cache: "no-store" });
      if (!response.ok) return;
      const data = await response.json();
      setOrders(data.orders || []);
    } catch {
      // Ignore.
    }
  };

  const saveConfig = async (event) => {
    event.preventDefault();
    setBusy("config");
    try {
      const response = await fetch("/api/personal/config", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Could not save configuration");
      setConfig(data.config);
      notify("success", "Personal UPI receiving is configured.");
    } catch (error) {
      notify("error", error instanceof Error ? error.message : "Could not save configuration");
    } finally {
      setBusy("");
    }
  };

  const regenerateSecret = async () => {
    if (
      !window.confirm(
        "Regenerate your webhook secret? Your existing Apps Script will stop working until you paste the new secret.",
      )
    ) {
      return;
    }

    setBusy("secret");
    try {
      const response = await fetch("/api/personal/config", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ regenerate_secret: true }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Could not regenerate secret");
      setConfig(data.config);
      notify("success", "Webhook secret regenerated. Update your Apps Script.");
    } catch (error) {
      notify("error", error instanceof Error ? error.message : "Could not regenerate secret");
    } finally {
      setBusy("");
    }
  };

  const testWebhook = async () => {
    setBusy("test");
    try {
      const response = await fetch("/api/personal/test-webhook", { method: "POST" });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Webhook test failed");
      notify("success", data.message || "Webhook connection verified.");
    } catch (error) {
      notify("error", error instanceof Error ? error.message : "Webhook test failed");
    } finally {
      setBusy("");
    }
  };

  const createPaymentLink = async (event) => {
    event.preventDefault();
    setBusy("link");
    try {
      const response = await fetch("/api/personal/create-order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ user_id: profile?.id, base_amount: Number(amount) }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Could not create payment link");
      setPaymentLink(data);
      notify("success", `Locked ${money(data.order?.unique_amount)} for this payment.`);
      await loadOrders();
    } catch (error) {
      notify("error", error instanceof Error ? error.message : "Could not create payment link");
    } finally {
      setBusy("");
    }
  };

  const rejectOrder = async (order) => {
    if (!window.confirm(`Reject ${money(order.unique_amount)} order? The amount will be released.`)) {
      return;
    }

    setBusy(`reject-${order.id}`);
    try {
      const response = await fetch("/api/personal/cancel-order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ order_id: order.id }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Could not reject order");
      notify("success", "Order rejected and the amount was released.");
      await loadOrders();
    } catch (error) {
      notify("error", error instanceof Error ? error.message : "Could not reject order");
    } finally {
      setBusy("");
    }
  };

  const confirmOrder = async (order) => {
    if (!window.confirm(`Confirm ${money(order.unique_amount)} as paid?`)) {
      return;
    }

    setBusy(`confirm-${order.id}`);
    try {
      const response = await fetch("/api/personal/confirm-order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ order_id: order.id }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        const message = Array.isArray(data.error) ? data.error[0]?.message : data.error;
        throw new Error(message || "Could not confirm order");
      }
      notify("success", "Payment confirmed and the order is marked as paid.");
      await loadOrders();
    } catch (error) {
      notify("error", error instanceof Error ? error.message : "Could not confirm order");
    } finally {
      setBusy("");
    }
  };

  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-40 border-b border-border bg-background/80 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-6">
          <div className="flex items-center gap-3">
            <Link
              href="/dashboard"
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-border bg-card text-muted transition-colors hover:text-text"
              title="Back to dashboard"
            >
              <ArrowLeft size={16} />
            </Link>
            <div>
              <p className="text-sm font-bold leading-none">Personal UPI QR</p>
              <p className="mt-1 text-[10px] font-bold uppercase tracking-widest text-muted">
                Auto-verify via Gmail
              </p>
            </div>
          </div>
          <span className="flex items-center gap-2 rounded-full border border-emerald-500/20 bg-emerald-500/10 px-3 py-1.5 text-[10px] font-bold uppercase tracking-widest text-emerald-400">
            <Zap size={12} /> Available for all users
          </span>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-6 py-8">
        {message && (
          <div
            className={`mb-6 flex items-center gap-2 rounded-2xl border p-4 text-sm ${
              message.type === "success"
                ? "border-emerald-500/20 bg-emerald-500/10 text-emerald-300"
                : "border-red-500/20 bg-red-500/10 text-red-300"
            }`}
          >
            {message.type === "success" ? <CheckCircle2 size={16} /> : <XCircle size={16} />}
            <span>{message.text}</span>
          </div>
        )}

        <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
          <StatCard label="Active locks" value={String(pendingCount)} icon={<Clock size={18} />} />
          <StatCard label="Confirmed" value={String(confirmedCount)} icon={<CheckCircle2 size={18} />} />
          <StatCard
            label="Configuration"
            value={config ? (config.is_active ? "Active" : "Paused") : "Not set up"}
            icon={<ShieldCheck size={18} />}
          />
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <section className="rounded-3xl border border-border bg-card p-6">
            <StepHeading step={1} title="Add your personal UPI ID" icon={<Smartphone size={16} />} />
            <p className="mb-4 text-xs text-muted">
              Use the UPI ID that receives FamPay / bank credits. This is only used to build the
              payment QR and does not change your merchant checkout.
            </p>
            <form onSubmit={saveConfig} className="space-y-4">
              <Field
                label="Personal UPI ID / VPA"
                value={form.upi_id}
                onChange={(value) => setForm({ ...form, upi_id: value })}
                placeholder="yourname@fam"
              />
              <Field
                label="Display name"
                value={form.payee_name}
                onChange={(value) => setForm({ ...form, payee_name: value })}
                placeholder="Your name"
              />
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="submit"
                  disabled={busy === "config"}
                  className="flex items-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-xs font-bold text-background disabled:opacity-60"
                >
                  {busy === "config" ? <Loader2 size={14} className="animate-spin" /> : null}
                  {config ? "Save changes" : "Enable personal QR"}
                </button>
                {config && (
                  <button
                    type="button"
                    onClick={() => {
                      const next = !config.is_active;
                      setBusy("config");
                      fetch("/api/personal/config", {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({ is_active: next }),
                      })
                        .then((response) => response.json().then((data) => ({ response, data })))
                        .then(({ response, data }) => {
                          if (!response.ok) throw new Error(data.error || "Could not update status");
                          setConfig(data.config);
                          notify("success", next ? "Personal QR enabled." : "Personal QR paused.");
                        })
                        .catch((error) =>
                          notify("error", error instanceof Error ? error.message : "Update failed"),
                        )
                        .finally(() => setBusy(""));
                    }}
                    disabled={busy === "config"}
                    className="rounded-xl border border-border bg-background px-4 py-2.5 text-xs font-bold disabled:opacity-60"
                  >
                    {config.is_active ? "Pause receiving" : "Resume receiving"}
                  </button>
                )}
              </div>
            </form>
          </section>

          <section className="rounded-3xl border border-border bg-card p-6">
            <StepHeading step={2} title="Copy your webhook details" icon={<Webhook size={16} />} />
            <p className="mb-4 text-xs text-muted">
              The Apps Script sends each payment email to this URL. The secret identifies your
              account and is unique to you.
            </p>
            <div className="space-y-3">
              <CopyBlock
                label="Webhook URL"
                value={webhookUrl}
                onCopy={() => copy(webhookUrl, "webhook_url")}
                copied={copied === "webhook_url"}
              />
              <CopyBlock
                label="Secret key"
                value={config?.webhook_secret || ""}
                placeholder="Save step 1 to generate your secret"
                onCopy={() => copy(config?.webhook_secret, "webhook_secret")}
                copied={copied === "webhook_secret"}
              />
            </div>
            {config && (
              <button
                type="button"
                onClick={regenerateSecret}
                disabled={busy === "secret"}
                className="mt-4 flex items-center gap-2 rounded-xl border border-border bg-background px-4 py-2.5 text-[11px] font-bold text-muted disabled:opacity-60"
              >
                {busy === "secret" ? (
                  <Loader2 size={13} className="animate-spin" />
                ) : (
                  <RefreshCcw size={13} />
                )}
                Regenerate secret
              </button>
            )}
          </section>

          <section className="rounded-3xl border border-border bg-card p-6 lg:col-span-2">
            <StepHeading step={3} title="Paste the Google Apps Script" icon={<Mail size={16} />} />
            <div className="mb-4 grid grid-cols-1 gap-2 text-xs text-muted sm:grid-cols-2 lg:grid-cols-4">
              <Instruction number={1}>
                Open{" "}
                <a
                  href="https://script.google.com"
                  target="_blank"
                  rel="noreferrer"
                  className="font-bold text-primary hover:underline"
                >
                  script.google.com
                </a>{" "}
                and create a new project.
              </Instruction>
              <Instruction number={2}>Paste the code below and save the project.</Instruction>
              <Instruction number={3}>
                Run <span className="font-mono text-text">setupTrigger()</span> once and allow Gmail
                access.
              </Instruction>
              <Instruction number={4}>
                A 1-minute time trigger checks unread payment emails automatically.
              </Instruction>
            </div>

            <div className="relative">
              <button
                type="button"
                onClick={() => copy(script, "script")}
                disabled={!config}
                className="absolute right-3 top-3 flex items-center gap-1.5 rounded-lg border border-border bg-card px-2.5 py-1.5 text-[10px] font-bold text-muted transition-colors hover:text-text disabled:opacity-40"
              >
                <Copy size={11} /> {copied === "script" ? "Copied" : "Copy code"}
              </button>
              <pre className="max-h-80 overflow-auto rounded-2xl border border-border bg-background p-4 text-[10px] leading-relaxed text-emerald-400/90">
                {config ? script : "// Complete step 1 to generate your webhook URL and secret."}
              </pre>
            </div>
          </section>

          <section className="rounded-3xl border border-border bg-card p-6 lg:col-span-2">
            <StepHeading step={4} title="Test and manage payments" icon={<QrCode size={16} />} />
            <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-xs text-muted">
                Send a test event to confirm your secret is wired correctly, or create a live
                payment link below.
              </p>
              <button
                type="button"
                onClick={testWebhook}
                disabled={!config || busy === "test"}
                className="flex items-center justify-center gap-2 rounded-xl border border-emerald-500/20 bg-emerald-500/10 px-4 py-2.5 text-xs font-bold text-emerald-400 disabled:opacity-50"
              >
                {busy === "test" ? (
                  <Loader2 size={14} className="animate-spin" />
                ) : (
                  <ShieldCheck size={14} />
                )}
                Test webhook
              </button>
            </div>

            <form
              onSubmit={createPaymentLink}
              className="mb-6 flex flex-col gap-2 rounded-2xl border border-border bg-background p-4 sm:flex-row sm:items-end"
            >
              <label className="flex-1">
                <span className="mb-1.5 block text-[10px] font-bold uppercase tracking-widest text-muted">
                  Amount to collect
                </span>
                <input
                  type="number"
                  min="1"
                  step="0.01"
                  value={amount}
                  onChange={(event) => setAmount(event.target.value)}
                  className="w-full rounded-xl border border-border bg-card px-3 py-2.5 text-xs outline-none focus:border-primary"
                />
              </label>
              <button
                type="submit"
                disabled={!config || busy === "link"}
                className="flex items-center justify-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-xs font-bold text-background disabled:opacity-60"
              >
                {busy === "link" ? <Loader2 size={14} className="animate-spin" /> : <QrCode size={14} />}
                Create QR link
              </button>
            </form>

            {paymentLink && (
              <div className="mb-6 rounded-2xl border border-emerald-500/20 bg-emerald-500/5 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-bold text-emerald-400">
                      Locked amount: {money(paymentLink.order?.unique_amount)}
                    </p>
                    <p className="mt-1 text-[11px] text-muted">
                      This exact amount is reserved until it is paid, rejected, or expires.
                    </p>
                  </div>
                  <a
                    href={paymentLink.checkout_url}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center gap-1.5 rounded-xl border border-emerald-500/20 bg-emerald-500/10 px-3 py-2 text-[11px] font-bold text-emerald-400"
                  >
                    Open checkout <ExternalLink size={12} />
                  </a>
                </div>
                <div className="mt-3 flex items-center gap-2">
                  <code className="min-w-0 flex-1 overflow-x-auto whitespace-nowrap rounded-xl border border-border bg-background px-3 py-2 text-[10px] text-muted">
                    {paymentLink.checkout_url}
                  </code>
                  <button
                    type="button"
                    onClick={() => copy(paymentLink.checkout_url, "payment_link")}
                    className="rounded-xl border border-border bg-background p-2.5"
                  >
                    <Copy size={13} />
                  </button>
                </div>
              </div>
            )}

            <div className="overflow-x-auto rounded-2xl border border-border">
              <table className="w-full min-w-[760px] text-left">
                <thead className="bg-background/50 text-[10px] font-bold uppercase tracking-wider text-muted">
                  <tr>
                    <th className="px-4 py-3">Unique amount</th>
                    <th className="px-4 py-3">Base</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">UTR / Ref</th>
                    <th className="px-4 py-3">Expires</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {orders.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-10 text-center text-xs italic text-muted">
                        No personal orders yet.
                      </td>
                    </tr>
                  ) : (
                    orders.map((order) => (
                      <tr
                        key={order.id}
                        className={`text-xs hover:bg-white/[0.03] ${
                          order.status === "verifying" ? "bg-sky-500/[0.06]" : ""
                        }`}
                      >
                        <td className="px-4 py-3 font-bold">{money(order.unique_amount)}</td>
                        <td className="px-4 py-3 text-muted">{money(order.base_amount)}</td>
                        <td className="px-4 py-3">
                          <span
                            className={`rounded-full border px-2 py-0.5 text-[9px] font-bold uppercase ${
                              statusStyles[order.status] || statusStyles.pending
                            }`}
                          >
                            {order.status}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          {order.utr_or_ref ? (
                            <div className="flex items-center gap-1.5">
                              <span className="font-mono text-[10px] font-bold tracking-wider text-text">
                                {order.utr_or_ref}
                              </span>
                              <button
                                type="button"
                                onClick={() => copy(order.utr_or_ref, `utr-${order.id}`)}
                                className="rounded border border-border bg-background p-1 text-muted transition-colors hover:text-text"
                                title="Copy UTR"
                              >
                                <Copy size={11} />
                              </button>
                              {copied === `utr-${order.id}` && (
                                <span className="text-[8px] font-bold text-primary">Copied</span>
                              )}
                            </div>
                          ) : (
                            <span className="text-muted">—</span>
                          )}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-[10px] text-muted">
                          {new Date(order.expires_at).toLocaleString("en-IN")}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex justify-end gap-1.5">
                            {["pending", "verifying"].includes(order.status) ? (
                              <>
                                <a
                                  href={`${origin}/pay/personal/${order.id}`}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="rounded-lg border border-border bg-background px-2 py-1 text-[9px] font-bold text-muted hover:text-text"
                                >
                                  Open
                                </a>
                                <button
                                  type="button"
                                  onClick={() => confirmOrder(order)}
                                  disabled={busy === `confirm-${order.id}`}
                                  className="rounded-lg border border-emerald-500/20 bg-emerald-500/10 px-2 py-1 text-[9px] font-bold text-emerald-400 disabled:opacity-50"
                                >
                                  {busy === `confirm-${order.id}` ? "..." : "Confirm"}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => rejectOrder(order)}
                                  disabled={busy === `reject-${order.id}`}
                                  className="rounded-lg border border-red-500/20 bg-red-500/10 px-2 py-1 text-[9px] font-bold text-red-400 disabled:opacity-50"
                                >
                                  {busy === `reject-${order.id}` ? "..." : "Reject"}
                                </button>
                              </>
                            ) : (
                              <span className="text-[9px] text-muted">—</span>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}

function StatCard({ label, value, icon }) {
  return (
    <div className="rounded-3xl border border-border bg-card p-5">
      <div className="mb-3 flex h-9 w-9 items-center justify-center rounded-xl border border-border bg-background text-primary">
        {icon}
      </div>
      <p className="text-[10px] font-bold uppercase tracking-widest text-muted">{label}</p>
      <p className="mt-1 text-2xl font-black">{value}</p>
    </div>
  );
}

function StepHeading({ step, title, icon }) {
  return (
    <div className="mb-4 flex items-center gap-3">
      <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-primary/10 text-xs font-black text-primary">
        {step}
      </span>
      <div className="flex items-center gap-2">
        <span className="text-primary">{icon}</span>
        <h2 className="font-bold">{title}</h2>
      </div>
    </div>
  );
}

function Instruction({ number, children }) {
  return (
    <div className="rounded-xl border border-border bg-background p-3">
      <span className="mb-1 flex h-5 w-5 items-center justify-center rounded-full bg-primary/10 text-[9px] font-black text-primary">
        {number}
      </span>
      <p className="leading-relaxed">{children}</p>
    </div>
  );
}

function Field({ label, value, onChange, placeholder }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-[10px] font-bold uppercase tracking-widest text-muted">
        {label}
      </span>
      <input
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        className="w-full rounded-xl border border-border bg-background px-3 py-2.5 text-xs outline-none focus:border-primary"
      />
    </label>
  );
}

function CopyBlock({ label, value, placeholder, onCopy, copied }) {
  return (
    <div>
      <div className="mb-1 flex items-center justify-between">
        <span className="text-[10px] font-bold uppercase tracking-widest text-muted">{label}</span>
        {copied && <span className="text-[9px] font-bold text-primary">Copied</span>}
      </div>
      <div className="flex items-center gap-2">
        <div className="min-w-0 flex-1 overflow-x-auto whitespace-nowrap rounded-xl border border-border bg-background px-3 py-2.5 font-mono text-[10px]">
          {value || <span className="font-sans text-muted">{placeholder || "—"}</span>}
        </div>
        <button
          type="button"
          onClick={onCopy}
          disabled={!value}
          className="rounded-xl border border-border bg-background p-2.5 hover:border-primary/40 disabled:opacity-40"
        >
          <Copy size={13} />
        </button>
      </div>
    </div>
  );
}
