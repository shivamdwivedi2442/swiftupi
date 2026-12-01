"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  Clock,
  Copy,
  Eye,
  EyeOff,
  FileText,
  KeyRound,
  LayoutDashboard,
  Link2,
  Loader2,
  Lock,
  LogOut,
  MessageSquare,
  QrCode,
  RefreshCcw,
  RotateCw,
  Send,
  ShieldCheck,
  Smartphone,
  Wallet,
  Webhook,
  XCircle,
  Zap,
} from "lucide-react";

const tabs = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "orders", label: "Orders", icon: FileText },
  { id: "credentials", label: "Credentials", icon: KeyRound },
  { id: "personal", label: "Personal UPI", icon: Smartphone, personal: true },
  { id: "personal-qr", label: "Personal QR", icon: QrCode, href: "/dashboard/personal-setup" },
  { id: "support", label: "Support Tickets", icon: MessageSquare },
  { id: "logs", label: "Webhook Logs", icon: Webhook },
];

const statuses = ["ALL", "PENDING", "PAID", "FAILED", "EXPIRED"];

function money(value) {
  return `₹${Number(value || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
}

function statusClass(status) {
  if (status === "PAID") return "border-emerald-500/20 bg-emerald-500/10 text-emerald-500";
  if (status === "FAILED") return "border-red-500/20 bg-red-500/10 text-red-500";
  if (status === "EXPIRED") return "border-zinc-500/20 bg-zinc-500/10 text-zinc-400";
  return "border-orange-500/20 bg-orange-500/10 text-orange-500";
}

function isStaffAuthor(role) {
  return role === "employee" || role === "super_admin";
}

function authorLabel(role) {
  if (role === "employee") return "Support Agent";
  if (role === "super_admin") return "Super Admin";
  return "You";
}

function appOrigin() {
  if (process.env.NEXT_PUBLIC_APP_URL) return process.env.NEXT_PUBLIC_APP_URL.replace(/\/+$/, "");
  if (typeof window !== "undefined") return window.location.origin;
  return "";
}

export default function MerchantDashboard({
  profile,
  merchant,
  initialOrders = [],
  initialLogs = [],
  initialTickets = [],
  initialMessages = [],
  blocked = false,
}) {
  const router = useRouter();
  const [tab, setTab] = useState("overview");
  const [orders, setOrders] = useState(initialOrders);
  const [logs, setLogs] = useState(initialLogs);
  const [tickets, setTickets] = useState(initialTickets);
  const [messages, setMessages] = useState(initialMessages);
  const [localProfile, setLocalProfile] = useState(profile);
  const [localMerchant, setLocalMerchant] = useState(merchant);
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [busy, setBusy] = useState("");
  const [message, setMessage] = useState(null);
  const [copied, setCopied] = useState("");
  const [revealSecrets, setRevealSecrets] = useState(false);
  const [selectedTicket, setSelectedTicket] = useState(initialTickets[0]?.id || "");
  const [ticketReply, setTicketReply] = useState("");
  const [ticketForm, setTicketForm] = useState({ subject: "", message: "" });
  const [settingsForm, setSettingsForm] = useState({
    full_name: profile?.full_name || "",
    business_name: merchant?.business_name || "",
    upi_id: merchant?.upi_id || "",
    webhook_url: merchant?.webhook_url || "",
  });
  const [personalForm, setPersonalForm] = useState({
    personal_upi_id: merchant?.personal_upi_id || "",
    upi_mode: merchant?.upi_mode || "business",
  });

  const allowPersonal = Boolean(localProfile?.allow_personal_upi);

  useEffect(() => {
    setOrders(initialOrders);
  }, [initialOrders]);

  useEffect(() => {
    setLogs(initialLogs);
  }, [initialLogs]);

  useEffect(() => {
    setTickets(initialTickets);
    setMessages(initialMessages);
    if (!selectedTicket && initialTickets[0]) setSelectedTicket(initialTickets[0].id);
  }, [initialTickets, initialMessages]);

  useEffect(() => {
    setLocalProfile(profile);
    setLocalMerchant(merchant);
    setSettingsForm({
      full_name: profile?.full_name || "",
      business_name: merchant?.business_name || "",
      upi_id: merchant?.upi_id || "",
      webhook_url: merchant?.webhook_url || "",
    });
    setPersonalForm({
      personal_upi_id: merchant?.personal_upi_id || "",
      upi_mode: merchant?.upi_mode || "business",
    });
  }, [profile, merchant]);

  useEffect(() => {
    if (!allowPersonal && tab === "personal") setTab("overview");
  }, [allowPersonal, tab]);

  useEffect(() => {
    if (blocked) return;
    const timer = setInterval(async () => {
      try {
        const response = await fetch("/api/merchant/orders", { cache: "no-store" });
        if (!response.ok) return;
        const data = await response.json();
        if (Array.isArray(data.orders)) setOrders(data.orders);
      } catch {
        // Ignore transient polling failures.
      }
    }, 15000);
    return () => clearInterval(timer);
  }, [blocked]);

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

  const logout = async () => {
    await fetch("/api/auth/signout", { method: "POST" });
    router.replace("/login");
    router.refresh();
  };

  const loadTickets = async () => {
    try {
      const response = await fetch("/api/merchant/tickets", { cache: "no-store" });
      if (!response.ok) return;
      const data = await response.json();
      setTickets(data.tickets || []);
      setMessages(data.messages || []);
      if (!selectedTicket && data.tickets?.[0]) setSelectedTicket(data.tickets[0].id);
    } catch {
      // Ignore.
    }
  };

  const paidOrders = useMemo(() => orders.filter((order) => order.status === "PAID"), [orders]);
  const revenue = useMemo(
    () => paidOrders.reduce((sum, order) => sum + Number(order.amount), 0),
    [paidOrders],
  );
  const pendingOrders = useMemo(
    () => orders.filter((order) => order.status === "PENDING"),
    [orders],
  );
  const failedOrders = useMemo(
    () => orders.filter((order) => order.status === "FAILED"),
    [orders],
  );
  const successfulWebhooks = logs.filter((log) => log.status === "SUCCESS").length;

  const filteredOrders = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return orders.filter((order) => {
      if (statusFilter !== "ALL" && order.status !== statusFilter) return false;
      if (!needle) return true;
      return [order.order_id, order.id, order.utr, order.customer_email]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(needle));
    });
  }, [orders, query, statusFilter]);

  const personalPending = pendingOrders.filter((order) => order.payment_mode === "personal");

  const approveOrder = async (order) => {
    let utr = order.utr || "";
    if (!utr) {
      const entered = window.prompt("Enter the 12-digit UTR to approve this order");
      if (!entered) return;
      utr = entered.replace(/\D/g, "");
      if (!/^\d{12}$/.test(utr)) {
        notify("error", "UTR must be exactly 12 digits");
        return;
      }
    }

    setBusy(order.id);
    try {
      const response = await fetch(`/api/merchant/orders/${order.id}/approve`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ utr }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Approve failed");
      notify(
        data.webhook?.delivered ? "success" : "error",
        data.webhook?.delivered
          ? "Order approved and signed webhook delivered."
          : `Order approved. Webhook: ${data.webhook?.error || "not delivered"}`,
      );
      router.refresh();
    } catch (error) {
      notify("error", error instanceof Error ? error.message : "Approve failed");
    } finally {
      setBusy("");
    }
  };

  const rejectOrder = async (order) => {
    if (!window.confirm(`Reject order ${order.order_id}?`)) return;
    setBusy(order.id);
    try {
      const response = await fetch(`/api/merchant/orders/${order.id}/reject`, {
        method: "POST",
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Reject failed");
      notify("success", "Order rejected and a signed failed webhook was sent.");
      router.refresh();
    } catch (error) {
      notify("error", error instanceof Error ? error.message : "Reject failed");
    } finally {
      setBusy("");
    }
  };

  const saveSettings = async (event) => {
    event.preventDefault();
    setBusy("settings");
    try {
      const response = await fetch("/api/merchant/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(settingsForm),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Could not save settings");
      setLocalMerchant(data.merchant);
      setLocalProfile(data.profile);
      notify("success", "Workspace settings saved.");
      router.refresh();
    } catch (error) {
      notify("error", error instanceof Error ? error.message : "Could not save settings");
    } finally {
      setBusy("");
    }
  };

  const savePersonal = async (event) => {
    event.preventDefault();
    setBusy("personal");
    try {
      const response = await fetch("/api/merchant/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(personalForm),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Could not save personal UPI settings");
      setLocalMerchant(data.merchant);
      notify("success", "Personal UPI settings saved.");
      router.refresh();
    } catch (error) {
      notify("error", error instanceof Error ? error.message : "Could not save personal settings");
    } finally {
      setBusy("");
    }
  };

  const rotate = async (target) => {
    const labels = {
      api_key: "API key",
      api_secret: "API secret",
      webhook_secret: "webhook secret",
      sms_webhook_secret: "personal SMS webhook secret",
      all: "all credentials",
    };
    if (!window.confirm(`Rotate ${labels[target]}? Existing integrations will stop working until updated.`)) {
      return;
    }

    setBusy(`rotate-${target}`);
    try {
      const response = await fetch("/api/merchant/rotate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ target }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Rotation failed");
      setLocalMerchant(data.merchant);
      notify("success", `${labels[target]} rotated.`);
      router.refresh();
    } catch (error) {
      notify("error", error instanceof Error ? error.message : "Rotation failed");
    } finally {
      setBusy("");
    }
  };

  const createTicket = async (event) => {
    event.preventDefault();
    setBusy("ticket");
    try {
      const response = await fetch("/api/merchant/tickets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(ticketForm),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Could not create ticket");
      setTicketForm({ subject: "", message: "" });
      setSelectedTicket(data.ticket?.id || "");
      await loadTickets();
      notify("success", "Support ticket created.");
    } catch (error) {
      notify("error", error instanceof Error ? error.message : "Could not create ticket");
    } finally {
      setBusy("");
    }
  };

  const replyTicket = async (event) => {
    event.preventDefault();
    if (!selectedTicket) return;
    setBusy("reply");
    try {
      const response = await fetch(`/api/merchant/tickets/${selectedTicket}/messages`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: ticketReply }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Could not send reply");
      setTicketReply("");
      await loadTickets();
    } catch (error) {
      notify("error", error instanceof Error ? error.message : "Could not send reply");
    } finally {
      setBusy("");
    }
  };

  const refreshAll = async () => {
    router.refresh();
    await loadTickets();
  };

  if (blocked && localProfile?.is_suspended === true) {
    return (
      <div className="flex min-h-screen items-center justify-center px-6">
        <div className="max-w-md rounded-3xl border border-red-500/20 bg-card p-8 text-center">
          <Lock className="mx-auto mb-4 text-red-500" size={40} />
          <h1 className="text-2xl font-bold">Account suspended</h1>
          <p className="mt-2 text-sm text-muted">
            Your SwiftUPI workspace is suspended. Contact the super admin to restore access.
          </p>
          <button
            onClick={logout}
            className="mt-6 rounded-xl border border-border bg-background px-5 py-2.5 text-sm font-bold"
          >
            Sign out
          </button>
        </div>
      </div>
    );
  }

  const activeTicket = tickets.find((ticket) => ticket.id === selectedTicket) || tickets[0];
  const activeMessages = messages.filter((item) => item.ticket_id === activeTicket?.id);
  const smsUrl = localMerchant?.sms_webhook_secret
    ? `${appOrigin()}/api/v1/webhooks/personal-sms/${localMerchant.sms_webhook_secret}`
    : "";

  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-40 border-b border-border bg-background/80 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-6">
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary emerald-glow">
              <Zap size={18} className="fill-current text-background" />
            </span>
            <div>
              <p className="text-sm font-bold leading-none">SwiftUPI</p>
              <p className="mt-1 text-[10px] font-bold uppercase tracking-widest text-muted">
                Merchant Workspace
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <div className="hidden text-right sm:block">
              <p className="text-xs font-bold">{localProfile?.full_name || localMerchant?.business_name}</p>
              <p className="text-[10px] text-muted">{localProfile?.email}</p>
            </div>
            <button
              onClick={refreshAll}
              className="rounded-xl border border-border bg-card p-2.5 text-muted transition-colors hover:text-text"
              title="Refresh"
            >
              <RefreshCcw size={15} />
            </button>
            <button
              onClick={logout}
              className="rounded-xl border border-red-500/20 bg-red-500/10 p-2.5 text-red-400 transition-colors hover:bg-red-500/20"
              title="Sign out"
            >
              <LogOut size={15} />
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-6 py-8">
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

        <div className="mb-6 flex flex-wrap items-center gap-2 border-b border-border">
          {tabs
            .filter((item) => !item.personal || allowPersonal)
            .map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  onClick={() => {
                    if (item.href) {
                      router.push(item.href);
                      return;
                    }
                    setTab(item.id);
                  }}
                  className={`-mb-px flex items-center gap-2 border-b-2 px-4 py-3 text-sm font-bold transition-colors ${
                    tab === item.id
                      ? "border-primary text-primary"
                      : "border-transparent text-muted hover:text-text"
                  }`}
                >
                  <Icon size={15} /> {item.label}
                </button>
              );
            })}
        </div>

        {tab === "overview" && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <StatCard label="Revenue" value={money(revenue)} icon={<Wallet size={18} />} />
              <StatCard label="Paid orders" value={String(paidOrders.length)} icon={<CheckCircle2 size={18} />} />
              <StatCard label="Pending UTR" value={String(pendingOrders.length)} icon={<Clock size={18} />} />
              <StatCard label="Failed" value={String(failedOrders.length)} icon={<XCircle size={18} />} />
            </div>

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
              <div className="rounded-3xl border border-border bg-card p-6 lg:col-span-2">
                <div className="mb-4 flex items-center justify-between">
                  <h2 className="font-bold">Recent orders</h2>
                  <button
                    onClick={() => setTab("orders")}
                    className="text-xs font-bold text-primary hover:underline"
                  >
                    View all
                  </button>
                </div>
                <OrderTable
                  orders={orders.slice(0, 8)}
                  busy={busy}
                  onApprove={approveOrder}
                  onReject={rejectOrder}
                />
              </div>

              <div className="space-y-4">
                <div className="rounded-3xl border border-border bg-card p-6">
                  <div className="mb-3 flex items-center gap-2">
                    <ShieldCheck size={16} className="text-primary" />
                    <h2 className="font-bold">Workspace health</h2>
                  </div>
                  <InfoRow label="Business UPI" value={localMerchant?.upi_id || "Not configured"} />
                  <InfoRow label="Webhook URL" value={localMerchant?.webhook_url || "Not configured"} />
                  <InfoRow label="Active mode" value={localMerchant?.upi_mode === "personal" ? "Personal UPI" : "Business UPI"} />
                  <InfoRow label="Webhook deliveries" value={`${successfulWebhooks} success`} />
                  <InfoRow label="Personal UPI" value={allowPersonal ? "Enabled" : "Locked"} />
                </div>

                <div className="rounded-3xl border border-border bg-card p-6">
                  <div className="mb-3 flex items-center gap-2">
                    <Link2 size={16} className="text-secondary" />
                    <h2 className="font-bold">Botnoob endpoints</h2>
                  </div>
                  <code className="block rounded-xl border border-border bg-background p-3 text-[10px] leading-relaxed text-emerald-400/90">
                    POST /api/v1/orders/create{"\n"}
                    GET /api/v1/orders/&#123;payment_id&#125;{"\n"}
                    POST /api/v1/webhooks/bank-sms{"\n"}
                    GET /checkout/&#123;payment_id&#125;
                  </code>
                </div>
              </div>
            </div>
          </div>
        )}

        {tab === "orders" && (
          <section className="space-y-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-wrap gap-2">
                <input
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Search order, UTR, email..."
                  className="w-72 rounded-xl border border-border bg-card px-3 py-2 text-xs outline-none focus:border-primary"
                />
                <select
                  value={statusFilter}
                  onChange={(event) => setStatusFilter(event.target.value)}
                  className="rounded-xl border border-border bg-card px-3 py-2 text-xs outline-none focus:border-primary"
                >
                  {statuses.map((status) => (
                    <option key={status} value={status}>
                      {status === "ALL" ? "All statuses" : status}
                    </option>
                  ))}
                </select>
              </div>
              <p className="text-xs text-muted">
                {filteredOrders.length} of {orders.length} orders
              </p>
            </div>
            <div className="overflow-hidden rounded-3xl border border-border bg-card p-4">
              <OrderTable
                orders={filteredOrders}
                busy={busy}
                onApprove={approveOrder}
                onReject={rejectOrder}
                onCopy={copy}
                copied={copied}
              />
            </div>
          </section>
        )}

        {tab === "credentials" && (
          <section className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <form onSubmit={saveSettings} className="space-y-4 rounded-3xl border border-border bg-card p-6">
              <h2 className="font-bold">Merchant profile</h2>
              <Field
                label="Full name"
                value={settingsForm.full_name}
                onChange={(value) => setSettingsForm({ ...settingsForm, full_name: value })}
              />
              <Field
                label="Business name"
                value={settingsForm.business_name}
                onChange={(value) => setSettingsForm({ ...settingsForm, business_name: value })}
              />
              <Field
                label="Business UPI ID / VPA"
                value={settingsForm.upi_id}
                onChange={(value) => setSettingsForm({ ...settingsForm, upi_id: value })}
                placeholder="business@upi"
              />
              <Field
                label="Webhook URL"
                value={settingsForm.webhook_url}
                onChange={(value) => setSettingsForm({ ...settingsForm, webhook_url: value })}
                placeholder="https://new.tg"
              />
              <button
                type="submit"
                disabled={busy === "settings"}
                className="flex items-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-xs font-bold text-background disabled:opacity-60"
              >
                {busy === "settings" ? <Loader2 size={14} className="animate-spin" /> : null}
                Save profile
              </button>
            </form>

            <div className="space-y-4 rounded-3xl border border-border bg-card p-6">
              <div className="flex items-center justify-between">
                <h2 className="font-bold">API credentials</h2>
                <button
                  onClick={() => setRevealSecrets((value) => !value)}
                  className="flex items-center gap-1.5 rounded-xl border border-border bg-background px-3 py-2 text-[10px] font-bold"
                >
                  {revealSecrets ? <EyeOff size={12} /> : <Eye size={12} />}
                  {revealSecrets ? "Hide" : "Reveal"}
                </button>
              </div>

              <CredentialRow
                label="API Key"
                value={localMerchant?.api_key || ""}
                display={localMerchant?.api_key || "Not generated"}
                onCopy={() => copy(localMerchant?.api_key, "api_key")}
                copied={copied === "api_key"}
                onRotate={() => rotate("api_key")}
                busy={busy === "rotate-api_key"}
              />
              <CredentialRow
                label="API Secret"
                value={localMerchant?.api_secret || ""}
                display={
                  revealSecrets
                    ? localMerchant?.api_secret || "Not generated"
                    : localMerchant?.api_secret
                      ? "•".repeat(Math.min(localMerchant.api_secret.length, 40))
                      : "Not generated"
                }
                onCopy={() => copy(localMerchant?.api_secret, "api_secret")}
                copied={copied === "api_secret"}
                onRotate={() => rotate("api_secret")}
                busy={busy === "rotate-api_secret"}
              />
              <CredentialRow
                label="Webhook Secret"
                value={localMerchant?.webhook_secret || ""}
                display={
                  revealSecrets
                    ? localMerchant?.webhook_secret || "Using global WEBHOOK_SECRET"
                    : localMerchant?.webhook_secret
                      ? "•".repeat(Math.min(localMerchant.webhook_secret.length, 40))
                      : "Using global WEBHOOK_SECRET"
                }
                onCopy={() => copy(localMerchant?.webhook_secret, "webhook_secret")}
                copied={copied === "webhook_secret"}
                onRotate={() => rotate("webhook_secret")}
                busy={busy === "rotate-webhook_secret"}
              />

              <div className="rounded-2xl border border-border bg-background p-4 text-[11px] text-muted">
                Webhook deliveries are signed as{" "}
                <span className="font-mono text-text">HMAC-SHA256(rawBody, webhook_secret)</span>{" "}
                and sent in <span className="font-mono text-text">X-SwiftUPI-Signature</span>.
              </div>

              <button
                onClick={() => rotate("all")}
                disabled={busy === "rotate-all"}
                className="flex items-center gap-2 rounded-xl border border-red-500/20 bg-red-500/10 px-4 py-2.5 text-xs font-bold text-red-400 disabled:opacity-60"
              >
                <RotateCw size={13} /> Rotate all credentials
              </button>
            </div>
          </section>
        )}

        {tab === "personal" && allowPersonal && (
          <section className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <form onSubmit={savePersonal} className="space-y-4 rounded-3xl border border-emerald-500/20 bg-card p-6">
              <div className="flex items-center gap-2">
                <Smartphone size={16} className="text-primary" />
                <h2 className="font-bold">Personal UPI mode</h2>
              </div>
              <p className="text-xs text-muted">
                Route orders to your personal VPA and auto-verify credits from your Android
                notification listener.
              </p>
              <Field
                label="Personal UPI ID / VPA"
                value={personalForm.personal_upi_id}
                onChange={(value) => setPersonalForm({ ...personalForm, personal_upi_id: value })}
                placeholder="yourname@ybl"
              />
              <label className="block">
                <span className="mb-1.5 block text-[10px] font-bold uppercase tracking-widest text-muted">
                  Active payment mode
                </span>
                <select
                  value={personalForm.upi_mode}
                  onChange={(event) => setPersonalForm({ ...personalForm, upi_mode: event.target.value })}
                  className="w-full rounded-xl border border-border bg-background px-3 py-2.5 text-xs outline-none focus:border-primary"
                >
                  <option value="business">Business UPI (gateway)</option>
                  <option value="personal">Personal UPI (friend phone)</option>
                </select>
              </label>
              <div className="flex flex-wrap gap-2">
                <button
                  type="submit"
                  disabled={busy === "personal"}
                  className="rounded-xl bg-primary px-5 py-2.5 text-xs font-bold text-background disabled:opacity-60"
                >
                  {busy === "personal" ? "Saving..." : "Save personal settings"}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPersonalForm({
                      personal_upi_id: localMerchant?.personal_upi_id || "",
                      upi_mode: "business",
                    });
                  }}
                  className="rounded-xl border border-border bg-background px-4 py-2.5 text-xs font-bold"
                >
                  Switch back to business
                </button>
              </div>
            </form>

            <div className="space-y-4">
              <div className="rounded-3xl border border-border bg-card p-6">
                <div className="mb-3 flex items-center justify-between">
                  <h2 className="font-bold">Android SMS webhook</h2>
                  <button
                    onClick={() => rotate("sms_webhook_secret")}
                    disabled={busy === "rotate-sms_webhook_secret"}
                    className="flex items-center gap-1.5 rounded-xl border border-border bg-background px-3 py-2 text-[10px] font-bold disabled:opacity-50"
                  >
                    <RotateCw size={12} /> Rotate
                  </button>
                </div>
                <p className="text-xs text-muted">
                  Configure this URL in your notification listener app. Only your own pending
                  orders are matched.
                </p>
                <div className="mt-4 space-y-3">
                  <CopyBlock
                    label="Webhook URL"
                    value={smsUrl}
                    onCopy={() => copy(smsUrl, "sms_url")}
                    copied={copied === "sms_url"}
                  />
                  <CopyBlock
                    label="Webhook Secret"
                    value={localMerchant?.sms_webhook_secret || ""}
                    onCopy={() => copy(localMerchant?.sms_webhook_secret, "sms_secret")}
                    copied={copied === "sms_secret"}
                  />
                </div>
                <pre className="mt-4 overflow-x-auto rounded-2xl border border-border bg-background p-4 text-[10px] leading-relaxed text-emerald-400/90">
{`POST ${smsUrl || "/api/v1/webhooks/personal-sms/{secret}"}
Content-Type: application/json
x-bank-sms-secret: ${localMerchant?.sms_webhook_secret || "{secret}"}

{ "text": "Rs.499 credited. UTR 123456789012." }`}
                </pre>
              </div>

              <div className="rounded-3xl border border-border bg-card p-6">
                <h2 className="mb-3 font-bold">Pending personal UTRs</h2>
                <OrderTable
                  orders={personalPending}
                  busy={busy}
                  onApprove={approveOrder}
                  onReject={rejectOrder}
                  onCopy={copy}
                  copied={copied}
                  compact
                />
              </div>
            </div>
          </section>
        )}

        {tab === "support" && (
          <section className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <div className="space-y-4 lg:col-span-1">
              <form onSubmit={createTicket} className="space-y-3 rounded-3xl border border-border bg-card p-5">
                <h2 className="font-bold">User support ticket</h2>
                <p className="text-[11px] text-muted">
                  Open a ticket and the support team will reply here.
                </p>
                <input
                  value={ticketForm.subject}
                  onChange={(event) => setTicketForm({ ...ticketForm, subject: event.target.value })}
                  placeholder="Subject"
                  required
                  className="w-full rounded-xl border border-border bg-background px-3 py-2.5 text-xs outline-none focus:border-primary"
                />
                <textarea
                  value={ticketForm.message}
                  onChange={(event) => setTicketForm({ ...ticketForm, message: event.target.value })}
                  placeholder="Describe the issue"
                  rows={4}
                  required
                  className="w-full rounded-xl border border-border bg-background px-3 py-2.5 text-xs outline-none focus:border-primary"
                />
                <button
                  type="submit"
                  disabled={busy === "ticket"}
                  className="flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-xs font-bold text-background disabled:opacity-60"
                >
                  <Send size={13} /> Open ticket
                </button>
              </form>

              <div className="rounded-3xl border border-border bg-card p-3">
                {tickets.length === 0 ? (
                  <p className="p-4 text-center text-xs text-muted">No tickets yet.</p>
                ) : (
                  tickets.map((ticket) => (
                    <button
                      key={ticket.id}
                      onClick={() => setSelectedTicket(ticket.id)}
                      className={`mb-1 block w-full rounded-2xl p-3 text-left transition-colors ${
                        selectedTicket === ticket.id ? "bg-primary/10" : "hover:bg-white/5"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-xs font-bold">{ticket.subject}</span>
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[9px] font-bold ${
                            ticket.status === "OPEN"
                              ? "border-orange-500/20 bg-orange-500/10 text-orange-400"
                              : "border-zinc-500/20 bg-zinc-500/10 text-zinc-400"
                          }`}
                        >
                          {ticket.status}
                        </span>
                      </div>
                      <p className="mt-1 text-[10px] text-muted">
                        {new Date(ticket.updated_at).toLocaleString("en-IN")}
                      </p>
                    </button>
                  ))
                )}
              </div>
            </div>

            <div className="rounded-3xl border border-border bg-card p-5 lg:col-span-2">
              {!activeTicket ? (
                <div className="flex h-full min-h-64 flex-col items-center justify-center text-center">
                  <MessageSquare className="mb-3 text-muted" size={32} />
                  <p className="text-sm font-bold">Select a ticket</p>
                  <p className="text-xs text-muted">Conversations with support staff appear here.</p>
                </div>
              ) : (
                <>
                  <div className="mb-4 flex items-start justify-between gap-3 border-b border-border pb-4">
                    <div>
                      <h2 className="font-bold">{activeTicket.subject}</h2>
                      <p className="mt-1 text-[10px] text-muted">
                        Opened {new Date(activeTicket.created_at).toLocaleString("en-IN")}
                      </p>
                    </div>
                    <span
                      className={`rounded-full border px-2.5 py-1 text-[10px] font-bold ${
                        activeTicket.status === "OPEN"
                          ? "border-orange-500/20 bg-orange-500/10 text-orange-400"
                          : "border-zinc-500/20 bg-zinc-500/10 text-zinc-400"
                      }`}
                    >
                      {activeTicket.status}
                    </span>
                  </div>

                  <div className="max-h-96 space-y-3 overflow-y-auto pr-1">
                    {activeMessages.map((item) => (
                      <div
                        key={item.id}
                        className={`max-w-[85%] rounded-2xl border p-3 text-xs ${
                          isStaffAuthor(item.author_role)
                            ? "ml-auto border-primary/20 bg-primary/10"
                            : "border-border bg-background"
                        }`}
                      >
                        <p className="mb-1 text-[9px] font-bold uppercase tracking-widest text-muted">
                          {authorLabel(item.author_role)}
                        </p>
                        <p className="whitespace-pre-wrap text-text/90">{item.body}</p>
                        <p className="mt-2 text-[9px] text-muted">
                          {new Date(item.created_at).toLocaleString("en-IN")}
                        </p>
                      </div>
                    ))}
                  </div>

                  {activeTicket.status === "OPEN" ? (
                    <form onSubmit={replyTicket} className="mt-4 flex gap-2">
                      <input
                        value={ticketReply}
                        onChange={(event) => setTicketReply(event.target.value)}
                        placeholder="Write a reply..."
                        className="flex-1 rounded-xl border border-border bg-background px-3 py-2.5 text-xs outline-none focus:border-primary"
                      />
                      <button
                        type="submit"
                        disabled={busy === "reply"}
                        className="rounded-xl bg-primary px-4 py-2.5 text-xs font-bold text-background disabled:opacity-60"
                      >
                        Send
                      </button>
                    </form>
                  ) : (
                    <p className="mt-4 rounded-xl border border-border bg-background p-3 text-xs text-muted">
                      This ticket is closed.
                    </p>
                  )}
                </>
              )}
            </div>
          </section>
        )}

        {tab === "logs" && (
          <section className="overflow-hidden rounded-3xl border border-border bg-card">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[800px] text-left">
                <thead className="bg-background/50 text-[10px] font-bold uppercase tracking-wider text-muted">
                  <tr>
                    <th className="px-5 py-4">Event</th>
                    <th className="px-5 py-4">Target</th>
                    <th className="px-5 py-4">Status</th>
                    <th className="px-5 py-4">HTTP</th>
                    <th className="px-5 py-4">Created</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {logs.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-5 py-12 text-center text-xs italic text-muted">
                        No webhook deliveries yet.
                      </td>
                    </tr>
                  ) : (
                    logs.map((log) => (
                      <tr key={log.id} className="text-xs hover:bg-white/[0.03]">
                        <td className="px-5 py-4 font-mono">{log.event}</td>
                        <td className="max-w-[240px] truncate px-5 py-4 font-mono text-muted">
                          {log.target_url || "—"}
                        </td>
                        <td className="px-5 py-4">
                          <span
                            className={`rounded-full border px-2 py-0.5 text-[9px] font-bold ${
                              log.status === "SUCCESS"
                                ? "border-emerald-500/20 bg-emerald-500/10 text-emerald-500"
                                : log.status === "SKIPPED"
                                  ? "border-zinc-500/20 bg-zinc-500/10 text-zinc-400"
                                  : "border-red-500/20 bg-red-500/10 text-red-400"
                            }`}
                          >
                            {log.status}
                          </span>
                        </td>
                        <td className="px-5 py-4 font-mono text-muted">{log.response_code || "—"}</td>
                        <td className="px-5 py-4 text-muted">
                          {new Date(log.created_at).toLocaleString("en-IN")}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>
        )}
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

function InfoRow({ label, value }) {
  return (
    <div className="flex items-center justify-between gap-3 border-b border-border py-2 last:border-0">
      <span className="text-[10px] font-bold uppercase tracking-widest text-muted">{label}</span>
      <span className="max-w-[60%] truncate text-right text-xs font-medium">{value}</span>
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

function CredentialRow({ label, value, display, onCopy, copied, onRotate, busy }) {
  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between">
        <span className="text-[10px] font-bold uppercase tracking-widest text-muted">{label}</span>
        {copied && <span className="text-[9px] font-bold text-primary">Copied</span>}
      </div>
      <div className="flex items-center gap-2">
        <div className="min-w-0 flex-1 overflow-x-auto whitespace-nowrap rounded-xl border border-border bg-background px-3 py-2.5 font-mono text-xs">
          {display}
        </div>
        <button
          onClick={onCopy}
          disabled={!value}
          className="rounded-xl border border-border bg-background p-2.5 hover:border-primary/40 disabled:opacity-40"
          title="Copy"
        >
          <Copy size={14} />
        </button>
        <button
          onClick={onRotate}
          disabled={busy}
          className="rounded-xl border border-border bg-background p-2.5 hover:border-primary/40 disabled:opacity-40"
          title="Rotate"
        >
          {busy ? <Loader2 size={14} className="animate-spin" /> : <RotateCw size={14} />}
        </button>
      </div>
    </div>
  );
}

function CopyBlock({ label, value, onCopy, copied }) {
  return (
    <div>
      <div className="mb-1 flex items-center justify-between">
        <span className="text-[10px] font-bold uppercase tracking-widest text-muted">{label}</span>
        {copied && <span className="text-[9px] font-bold text-primary">Copied</span>}
      </div>
      <div className="flex items-center gap-2">
        <div className="min-w-0 flex-1 overflow-x-auto whitespace-nowrap rounded-xl border border-border bg-background px-3 py-2.5 font-mono text-[10px]">
          {value || "—"}
        </div>
        <button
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

function OrderTable({ orders, busy, onApprove, onReject, onCopy, copied, compact = false }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[720px] text-left">
        <thead className="text-[10px] font-bold uppercase tracking-wider text-muted">
          <tr>
            <th className="px-3 py-3">Order</th>
            {!compact && <th className="px-3 py-3">Mode</th>}
            <th className="px-3 py-3">Amount</th>
            <th className="px-3 py-3">Status</th>
            <th className="px-3 py-3">UTR</th>
            <th className="px-3 py-3">Created</th>
            <th className="px-3 py-3 text-right">Actions</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {orders.length === 0 ? (
            <tr>
              <td colSpan={compact ? 6 : 7} className="px-3 py-10 text-center text-xs italic text-muted">
                No orders found.
              </td>
            </tr>
          ) : (
            orders.map((order) => (
              <tr key={order.id} className="text-xs hover:bg-white/[0.03]">
                <td className="px-3 py-3">
                  <p className="font-mono font-semibold">{order.order_id}</p>
                  {onCopy && (
                    <button
                      onClick={() => onCopy(`${appOrigin()}/pay/${order.id}`, `link-${order.id}`)}
                      className="mt-1 flex items-center gap-1 text-[9px] text-muted hover:text-primary"
                    >
                      <Copy size={9} />
                      {copied === `link-${order.id}` ? "Copied" : "Copy checkout"}
                    </button>
                  )}
                </td>
                {!compact && (
                  <td className="px-3 py-3">
                    <span className="rounded-full border border-border bg-background px-2 py-0.5 text-[9px] font-bold uppercase text-muted">
                      {order.payment_mode || "business"}
                    </span>
                  </td>
                )}
                <td className="px-3 py-3 font-bold">{money(order.amount)}</td>
                <td className="px-3 py-3">
                  <span className={`rounded-full border px-2 py-0.5 text-[9px] font-bold ${statusClass(order.status)}`}>
                    {order.status}
                  </span>
                </td>
                <td className="px-3 py-3 font-mono text-muted">{order.utr || "—"}</td>
                <td className="whitespace-nowrap px-3 py-3 text-[10px] text-muted">
                  {new Date(order.created_at).toLocaleString("en-IN")}
                </td>
                <td className="px-3 py-3">
                  <div className="flex justify-end gap-1.5">
                    {order.status === "PENDING" ? (
                      <>
                        <button
                          onClick={() => onApprove(order)}
                          disabled={busy === order.id}
                          className="rounded-lg border border-emerald-500/20 bg-emerald-500/10 px-2 py-1 text-[9px] font-bold text-emerald-400 disabled:opacity-50"
                        >
                          {busy === order.id ? "..." : "Approve"}
                        </button>
                        <button
                          onClick={() => onReject(order)}
                          disabled={busy === order.id}
                          className="rounded-lg border border-red-500/20 bg-red-500/10 px-2 py-1 text-[9px] font-bold text-red-400 disabled:opacity-50"
                        >
                          Reject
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
  );
}
