"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Copy,
  FileText,
  Loader2,
  LogOut,
  MessageSquare,
  RefreshCcw,
  Search,
  ShieldCheck,
  Smartphone,
  Users,
  Wallet,
  Webhook,
  XCircle,
  Zap,
} from "lucide-react";

const tabs = [
  { id: "overview", label: "Overview", icon: ShieldCheck },
  { id: "users", label: "Users", icon: Users },
  { id: "orders", label: "All Orders", icon: FileText },
  { id: "support", label: "Support", icon: MessageSquare },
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

export default function SuperAdminDashboard({
  profile,
  initialUsers = [],
  initialMerchants = [],
  initialOrders = [],
  initialLogs = [],
  initialTickets = [],
  initialMessages = [],
}) {
  const router = useRouter();
  const canManage = profile?.role === "super_admin";
  const visibleTabs = tabs.filter((item) => item.id !== "users" || canManage);
  const [tab, setTab] = useState("overview");
  const [users, setUsers] = useState(initialUsers);
  const [merchants, setMerchants] = useState(initialMerchants);
  const [orders, setOrders] = useState(initialOrders);
  const [logs, setLogs] = useState(initialLogs);
  const [tickets, setTickets] = useState(initialTickets);
  const [messages, setMessages] = useState(initialMessages);
  const [selectedTicket, setSelectedTicket] = useState(initialTickets[0]?.id || "");
  const [reply, setReply] = useState("");
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [busy, setBusy] = useState("");
  const [message, setMessage] = useState(null);
  const [copied, setCopied] = useState("");

  useEffect(() => {
    setUsers(initialUsers);
    setMerchants(initialMerchants);
    setOrders(initialOrders);
    setLogs(initialLogs);
    setTickets(initialTickets);
    setMessages(initialMessages);
  }, [initialUsers, initialMerchants, initialOrders, initialLogs, initialTickets, initialMessages]);

  const merchantById = useMemo(
    () => new Map(merchants.map((merchant) => [merchant.id, merchant])),
    [merchants],
  );
  const merchantByUser = useMemo(
    () => new Map(merchants.filter((item) => item.user_id).map((item) => [item.user_id, item])),
    [merchants],
  );

  const paidOrders = useMemo(() => orders.filter((order) => order.status === "PAID"), [orders]);
  const revenue = useMemo(
    () => paidOrders.reduce((sum, order) => sum + Number(order.amount), 0),
    [paidOrders],
  );

  const filteredOrders = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return orders.filter((order) => {
      if (statusFilter !== "ALL" && order.status !== statusFilter) return false;
      if (!needle) return true;
      const merchant = merchantById.get(order.merchant_id);
      return [order.order_id, order.id, order.utr, order.customer_email, merchant?.business_name, merchant?.email]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(needle));
    });
  }, [orders, query, statusFilter, merchantById]);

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

  const patchUser = async (user, updates) => {
    setBusy(user.id);
    try {
      const response = await fetch(`/api/admin/users/${user.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(updates),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Could not update user");
      setUsers((previous) =>
        previous.map((item) => (item.id === user.id ? data.profile : item)),
      );
      if (data.merchant) {
        setMerchants((previous) =>
          previous.some((item) => item.id === data.merchant.id)
            ? previous.map((item) => (item.id === data.merchant.id ? data.merchant : item))
            : [...previous, data.merchant],
        );
      }
      notify("success", "User updated.");
      router.refresh();
    } catch (error) {
      notify("error", error instanceof Error ? error.message : "Could not update user");
    } finally {
      setBusy("");
    }
  };

  const approve = async (order) => {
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
      const response = await fetch(`/api/admin/orders/${order.id}/approve`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ utr }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Approve failed");
      setOrders((previous) =>
        previous.map((item) =>
          item.id === order.id ? { ...item, status: "PAID", utr: data.utr || utr } : item,
        ),
      );
      notify(
        data.webhook?.delivered ? "success" : "error",
        data.webhook?.delivered
          ? "Order approved and webhook delivered."
          : `Order approved. Webhook: ${data.webhook?.error || "not delivered"}`,
      );
      router.refresh();
    } catch (error) {
      notify("error", error instanceof Error ? error.message : "Approve failed");
    } finally {
      setBusy("");
    }
  };

  const reject = async (order) => {
    if (!window.confirm(`Reject order ${order.order_id}?`)) return;
    setBusy(order.id);
    try {
      const response = await fetch(`/api/admin/orders/${order.id}/reject`, { method: "POST" });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Reject failed");
      setOrders((previous) =>
        previous.map((item) => (item.id === order.id ? { ...item, status: "FAILED" } : item)),
      );
      notify("success", "Order rejected and merchant notified.");
      router.refresh();
    } catch (error) {
      notify("error", error instanceof Error ? error.message : "Reject failed");
    } finally {
      setBusy("");
    }
  };

  const sendReply = async (event) => {
    event.preventDefault();
    if (!selectedTicket) return;
    setBusy("reply");
    try {
      const response = await fetch(`/api/admin/tickets/${selectedTicket}/messages`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: reply }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Could not send reply");
      setReply("");
      setMessages((previous) => [...previous, data.message]);
      setTickets((previous) =>
        previous.map((item) =>
          item.id === selectedTicket ? { ...item, updated_at: new Date().toISOString() } : item,
        ),
      );
    } catch (error) {
      notify("error", error instanceof Error ? error.message : "Could not send reply");
    } finally {
      setBusy("");
    }
  };

  const toggleTicket = async (ticket, status) => {
    setBusy(ticket.id);
    try {
      const response = await fetch(`/api/admin/tickets/${ticket.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Could not update ticket");
      setTickets((previous) => previous.map((item) => (item.id === ticket.id ? data.ticket : item)));
      notify("success", status === "CLOSED" ? "Ticket resolved." : "Ticket reopened.");
      router.refresh();
    } catch (error) {
      notify("error", error instanceof Error ? error.message : "Could not update ticket");
    } finally {
      setBusy("");
    }
  };

  const activeTicket = tickets.find((ticket) => ticket.id === selectedTicket) || tickets[0];
  const activeUser = users.find((user) => user.id === activeTicket?.user_id);
  const activeMessages = messages.filter((item) => item.ticket_id === activeTicket?.id);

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
                {canManage ? "Super Admin Console" : "Support Console"}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <div className="hidden text-right sm:block">
              <p className="text-xs font-bold">{profile?.full_name || "Super Admin"}</p>
              <p className="text-[10px] text-muted">{profile?.email}</p>
            </div>
            <button
              onClick={() => router.refresh()}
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
            {message.type === "success" ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}
            <span>{message.text}</span>
          </div>
        )}

        <div className="mb-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard label="Platform revenue" value={money(revenue)} icon={<Wallet size={18} />} />
          <StatCard label="Merchants" value={String(users.length)} icon={<Users size={18} />} />
          <StatCard label="Paid orders" value={String(paidOrders.length)} icon={<CheckCircle2 size={18} />} />
          <StatCard
            label="Pending UTR"
            value={String(orders.filter((order) => order.status === "PENDING").length)}
            icon={<Clock size={18} />}
          />
        </div>

        <div className="mb-6 flex flex-wrap items-center gap-2 border-b border-border">
          {visibleTabs.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                onClick={() => setTab(item.id)}
                className={`-mb-px flex items-center gap-2 border-b-2 px-4 py-3 text-sm font-bold transition-colors ${
                  tab === item.id
                    ? "border-primary text-primary"
                    : "border-transparent text-muted hover:text-text"
                }`}
              >
                <Icon size={15} /> {item.label}
                {item.id === "users" && <span className="text-muted">({users.length})</span>}
                {item.id === "support" && (
                  <span className="text-muted">
                    ({tickets.filter((ticket) => ticket.status === "OPEN").length})
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {tab === "overview" && (
          <section className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <div className="rounded-3xl border border-border bg-card p-6 lg:col-span-2">
              <h2 className="mb-4 font-bold">Latest platform orders</h2>
              <OrderTable
                orders={orders.slice(0, 10)}
                merchantById={merchantById}
                busy={busy}
                canManage={canManage}
                onApprove={approve}
                onReject={reject}
                onCopy={copy}
                copied={copied}
              />
            </div>
            <div className="space-y-4">
              <div className="rounded-3xl border border-border bg-card p-6">
                <h2 className="mb-3 font-bold">Recent signups</h2>
                {users.slice(0, 6).map((user) => (
                  <div key={user.id} className="flex items-center justify-between border-b border-border py-2.5 last:border-0">
                    <div className="min-w-0">
                      <p className="truncate text-xs font-bold">{user.full_name || "Unnamed"}</p>
                      <p className="truncate text-[10px] text-muted">{user.email}</p>
                    </div>
                    <span className="ml-2 rounded-full border border-border bg-background px-2 py-0.5 text-[9px] font-bold uppercase text-muted">
                      {user.role === "super_admin"
                        ? "admin"
                        : user.role === "employee"
                          ? "employee"
                          : "user"}
                    </span>
                  </div>
                ))}
              </div>
              <div className="rounded-3xl border border-border bg-card p-6">
                <h2 className="mb-3 font-bold">Open tickets</h2>
                {tickets.filter((ticket) => ticket.status === "OPEN").length === 0 ? (
                  <p className="text-xs italic text-muted">No open support tickets.</p>
                ) : (
                  tickets
                    .filter((ticket) => ticket.status === "OPEN")
                    .slice(0, 5)
                    .map((ticket) => (
                      <button
                        key={ticket.id}
                        onClick={() => {
                          setSelectedTicket(ticket.id);
                          setTab("support");
                        }}
                        className="mb-1 block w-full rounded-xl p-2 text-left hover:bg-white/5"
                      >
                        <p className="truncate text-xs font-bold">{ticket.subject}</p>
                        <p className="text-[10px] text-muted">
                          {new Date(ticket.updated_at).toLocaleString("en-IN")}
                        </p>
                      </button>
                    ))
                )}
              </div>
            </div>
          </section>
        )}

        {tab === "users" && (
          <section className="space-y-4">
            <p className="text-xs text-muted">
              Grant personal UPI access, suspend abusive accounts, or assign support roles
              (employee or super admin).
            </p>
            <div className="overflow-hidden rounded-3xl border border-border bg-card">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[900px] text-left">
                  <thead className="bg-background/50 text-[10px] font-bold uppercase tracking-wider text-muted">
                    <tr>
                      <th className="px-5 py-4">Merchant</th>
                      <th className="px-5 py-4">UPI</th>
                      <th className="px-5 py-4">Role</th>
                      <th className="px-5 py-4">Personal UPI</th>
                      <th className="px-5 py-4">Status</th>
                      <th className="px-5 py-4">Joined</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {users.map((user) => {
                      const merchant = merchantByUser.get(user.id);
                      const isBusy = busy === user.id;
                      return (
                        <tr key={user.id} className="text-xs hover:bg-white/[0.03]">
                          <td className="px-5 py-4">
                            <p className="font-bold">{merchant?.business_name || user.full_name || "Unnamed"}</p>
                            <p className="text-[10px] text-muted">{user.email}</p>
                            <p className="mt-0.5 font-mono text-[9px] text-muted">
                              {merchant?.api_key || "no api key"}
                            </p>
                          </td>
                          <td className="px-5 py-4">
                            <p className="font-mono text-[10px]">{merchant?.upi_id || "—"}</p>
                            <p className="mt-1 text-[9px] uppercase text-muted">
                              mode: {merchant?.upi_mode || "business"}
                            </p>
                          </td>
                          <td className="px-5 py-4">
                            <select
                              value={user.role}
                              disabled={isBusy || user.id === profile.id}
                              onChange={(event) => patchUser(user, { role: event.target.value })}
                              className="rounded-lg border border-border bg-background px-2 py-1.5 text-[10px] font-bold outline-none focus:border-primary disabled:opacity-50"
                            >
                              <option value="user">user</option>
                              <option value="employee">employee</option>
                              <option value="super_admin">super_admin</option>
                            </select>
                          </td>
                          <td className="px-5 py-4">
                            <button
                              onClick={() =>
                                patchUser(user, { allow_personal_upi: !user.allow_personal_upi })
                              }
                              disabled={isBusy}
                              className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[10px] font-bold disabled:opacity-50 ${
                                user.allow_personal_upi
                                  ? "border-emerald-500/20 bg-emerald-500/10 text-emerald-400"
                                  : "border-border bg-background text-muted"
                              }`}
                            >
                              {isBusy ? (
                                <Loader2 size={11} className="animate-spin" />
                              ) : (
                                <Smartphone size={11} />
                              )}
                              {user.allow_personal_upi ? "Allowed" : "Locked"}
                            </button>
                          </td>
                          <td className="px-5 py-4">
                            <button
                              onClick={() => patchUser(user, { is_suspended: !user.is_suspended })}
                              disabled={isBusy || user.id === profile.id}
                              className={`rounded-lg border px-2.5 py-1.5 text-[10px] font-bold disabled:opacity-50 ${
                                user.is_suspended
                                  ? "border-red-500/20 bg-red-500/10 text-red-400"
                                  : "border-emerald-500/20 bg-emerald-500/10 text-emerald-400"
                              }`}
                            >
                              {user.is_suspended ? "Suspended" : "Active"}
                            </button>
                          </td>
                          <td className="whitespace-nowrap px-5 py-4 text-[10px] text-muted">
                            {new Date(user.created_at).toLocaleDateString("en-IN")}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </section>
        )}

        {tab === "orders" && (
          <section className="space-y-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-wrap gap-2">
                <div className="relative">
                  <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
                  <input
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    placeholder="Search order, UTR, merchant..."
                    className="w-72 rounded-xl border border-border bg-card py-2 pl-9 pr-3 text-xs outline-none focus:border-primary"
                  />
                </div>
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
              <p className="text-xs text-muted">{filteredOrders.length} orders</p>
            </div>
            <div className="overflow-hidden rounded-3xl border border-border bg-card p-4">
              <OrderTable
                orders={filteredOrders}
                merchantById={merchantById}
                busy={busy}
                canManage={canManage}
                onApprove={approve}
                onReject={reject}
                onCopy={copy}
                copied={copied}
              />
            </div>
          </section>
        )}

        {tab === "support" && (
          <section className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <div className="rounded-3xl border border-border bg-card p-3 lg:col-span-1">
              {tickets.length === 0 ? (
                <p className="p-6 text-center text-xs italic text-muted">No support tickets yet.</p>
              ) : (
                tickets.map((ticket) => {
                  const user = users.find((item) => item.id === ticket.user_id);
                  return (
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
                      <p className="mt-1 truncate text-[10px] text-muted">{user?.email || "Unknown user"}</p>
                      <p className="text-[9px] text-muted">
                        {new Date(ticket.updated_at).toLocaleString("en-IN")}
                      </p>
                    </button>
                  );
                })
              )}
            </div>

            <div className="rounded-3xl border border-border bg-card p-5 lg:col-span-2">
              {!activeTicket ? (
                <div className="flex h-full min-h-64 flex-col items-center justify-center text-center">
                  <MessageSquare className="mb-3 text-muted" size={32} />
                  <p className="text-sm font-bold">Select a ticket</p>
                  <p className="text-xs text-muted">Reply to users and resolve their tickets.</p>
                </div>
              ) : (
                <>
                  <div className="mb-4 flex items-start justify-between gap-3 border-b border-border pb-4">
                    <div>
                      <h2 className="font-bold">{activeTicket.subject}</h2>
                      <p className="mt-1 text-[10px] text-muted">
                        {activeUser?.email || "Unknown user"} ·{" "}
                        {new Date(activeTicket.created_at).toLocaleString("en-IN")}
                      </p>
                    </div>
                    <button
                      onClick={() =>
                        toggleTicket(activeTicket, activeTicket.status === "OPEN" ? "CLOSED" : "OPEN")
                      }
                      disabled={busy === activeTicket.id}
                      className={`rounded-lg border px-2.5 py-1.5 text-[10px] font-bold disabled:opacity-50 ${
                        activeTicket.status === "OPEN"
                          ? "border-zinc-500/20 bg-zinc-500/10 text-zinc-300"
                          : "border-emerald-500/20 bg-emerald-500/10 text-emerald-400"
                      }`}
                    >
                      {busy === activeTicket.id
                        ? "Saving..."
                        : activeTicket.status === "OPEN"
                          ? "Resolve ticket"
                          : "Reopen ticket"}
                    </button>
                  </div>

                  <div className="max-h-96 space-y-3 overflow-y-auto pr-1">
                    <div className="max-w-[85%] rounded-2xl border border-border bg-background p-3 text-xs">
                      <p className="mb-1 text-[9px] font-bold uppercase tracking-widest text-muted">
                        Original message
                      </p>
                      <p className="whitespace-pre-wrap text-text/90">{activeTicket.message}</p>
                    </div>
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
                    <form onSubmit={sendReply} className="mt-4 flex gap-2">
                      <input
                        value={reply}
                        onChange={(event) => setReply(event.target.value)}
                        placeholder="Reply to user..."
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
                      Ticket is closed. Reopen it to reply.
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
              <table className="w-full min-w-[900px] text-left">
                <thead className="bg-background/50 text-[10px] font-bold uppercase tracking-wider text-muted">
                  <tr>
                    <th className="px-5 py-4">Event</th>
                    <th className="px-5 py-4">Merchant</th>
                    <th className="px-5 py-4">Target</th>
                    <th className="px-5 py-4">Status</th>
                    <th className="px-5 py-4">HTTP</th>
                    <th className="px-5 py-4">Created</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {logs.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-5 py-12 text-center text-xs italic text-muted">
                        No webhook deliveries yet.
                      </td>
                    </tr>
                  ) : (
                    logs.map((log) => {
                      const merchant = log.merchant_id ? merchantById.get(log.merchant_id) : null;
                      return (
                        <tr key={log.id} className="text-xs hover:bg-white/[0.03]">
                          <td className="px-5 py-4 font-mono">{log.event}</td>
                          <td className="px-5 py-4">
                            <p className="text-[10px] font-bold">{merchant?.business_name || "—"}</p>
                            <p className="text-[9px] text-muted">{merchant?.email || ""}</p>
                          </td>
                          <td className="max-w-[220px] truncate px-5 py-4 font-mono text-muted">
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
                      );
                    })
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

function isStaffAuthor(role) {
  return role === "employee" || role === "super_admin";
}

function authorLabel(role) {
  if (role === "employee") return "Employee";
  if (role === "super_admin") return "Super Admin";
  return "User";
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

function OrderTable({ orders, merchantById, busy, canManage, onApprove, onReject, onCopy, copied }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[820px] text-left">
        <thead className="text-[10px] font-bold uppercase tracking-wider text-muted">
          <tr>
            <th className="px-3 py-3">Order</th>
            <th className="px-3 py-3">Merchant</th>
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
              <td colSpan={7} className="px-3 py-10 text-center text-xs italic text-muted">
                No orders found.
              </td>
            </tr>
          ) : (
            orders.map((order) => {
              const merchant = merchantById.get(order.merchant_id);
              return (
                <tr key={order.id} className="text-xs hover:bg-white/[0.03]">
                  <td className="px-3 py-3">
                    <p className="font-mono font-semibold">{order.order_id}</p>
                    <button
                      onClick={() => onCopy(`${window.location.origin}/pay/${order.id}`, `link-${order.id}`)}
                      className="mt-1 flex items-center gap-1 text-[9px] text-muted hover:text-primary"
                    >
                      <Copy size={9} />
                      {copied === `link-${order.id}` ? "Copied" : "Copy checkout"}
                    </button>
                  </td>
                  <td className="px-3 py-3">
                    <p className="text-[10px] font-bold">{merchant?.business_name || "Unknown"}</p>
                    <p className="text-[9px] text-muted">{merchant?.email || ""}</p>
                  </td>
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
                      {!canManage ? (
                        <span className="text-[9px] text-muted">Staff view</span>
                      ) : order.status === "PENDING" ? (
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
              );
            })
          )}
        </tbody>
      </table>
    </div>
  );
}
