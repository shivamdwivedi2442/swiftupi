"use client";

import { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import { QRCodeSVG } from "qrcode.react";
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Copy,
  Loader2,
  ShieldCheck,
  Smartphone,
  XCircle,
} from "lucide-react";

function formatExactAmount(amount) {
  return `₹${Number(amount || 0).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function formatTime(totalSeconds) {
  const safe = Math.max(0, totalSeconds);
  const minutes = Math.floor(safe / 60);
  const seconds = safe % 60;
  return `${minutes}:${seconds.toString().padStart(2, "0")}`;
}

const finalStatuses = ["confirmed", "rejected", "expired"];

export default function PersonalCheckoutClient({ order }) {
  const [status, setStatus] = useState(order.status);
  const [secondsLeft, setSecondsLeft] = useState(() =>
    Math.max(0, Math.floor((new Date(order.expires_at).getTime() - Date.now()) / 1000)),
  );
  const [cancelling, setCancelling] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState("");

  const expired = status === "expired" || (status === "pending" && secondsLeft <= 0);
  const formattedAmount = useMemo(
    () => formatExactAmount(order.unique_amount),
    [order.unique_amount],
  );

  useEffect(() => {
    const tick = () =>
      setSecondsLeft(
        Math.max(0, Math.floor((new Date(order.expires_at).getTime() - Date.now()) / 1000)),
      );
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [order.expires_at]);

  useEffect(() => {
    if (finalStatuses.includes(status)) return undefined;
    let active = true;

    const poll = async () => {
      try {
        const response = await fetch(`/api/personal/order-status?id=${order.id}`, {
          cache: "no-store",
        });
        if (!response.ok) return;
        const data = await response.json();
        if (active && data.order?.status) setStatus(data.order.status);
      } catch {
        // Network hiccups are ignored; the next poll retries.
      }
    };

    const timer = setInterval(poll, 4000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [order.id, status]);

  const copyUpiId = async () => {
    if (!order.upi_id) return;
    try {
      await navigator.clipboard.writeText(order.upi_id);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setError("Could not copy the UPI ID.");
    }
  };

  const cancelPayment = async () => {
    if (
      !window.confirm(
        "Cancel this payment? The reserved amount will be released immediately for other payers.",
      )
    ) {
      return;
    }

    setCancelling(true);
    setError("");
    try {
      const response = await fetch("/api/personal/cancel-order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ order_id: order.id }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(data.error || "Could not cancel this payment.");
        return;
      }
      setStatus("rejected");
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setCancelling(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4 py-10">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="w-full max-w-md overflow-hidden rounded-[2.5rem] border border-border bg-card shadow-2xl"
      >
        <div className="border-b border-border p-8 text-center">
          <div className="mb-6 flex items-center justify-between">
            <span className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-muted">
              <ShieldCheck size={14} className="text-primary" /> Personal UPI
            </span>
            <span
              className={`flex items-center gap-1.5 rounded-full border px-3 py-1 font-mono text-xs font-bold ${
                status === "confirmed"
                  ? "border-emerald-500/20 bg-emerald-500/10 text-emerald-500"
                  : status === "rejected"
                    ? "border-red-500/20 bg-red-500/10 text-red-500"
                    : expired
                      ? "border-zinc-500/20 bg-zinc-500/10 text-zinc-400"
                      : "border-orange-500/20 bg-orange-500/10 text-orange-500"
              }`}
            >
              <Clock size={14} />
              {status === "confirmed"
                ? "PAID"
                : status === "rejected"
                  ? "CANCELLED"
                  : expired
                    ? "EXPIRED"
                    : formatTime(secondsLeft)}
            </span>
          </div>

          <h1 className="mb-1 text-4xl font-black tracking-tight">{formattedAmount}</h1>
          <p className="text-sm text-muted">
            Paying to <span className="font-medium text-text">{order.payee_name}</span>
          </p>
          <p className="mt-1 text-xs text-muted">
            Order <span className="font-mono text-text">{order.id.slice(0, 8)}</span>
          </p>
        </div>

        <div className="flex flex-col items-center p-8">
          {status === "confirmed" ? (
            <motion.div
              initial={{ scale: 0.85, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              className="flex flex-col items-center py-10 text-center"
            >
              <div className="mb-6 flex h-20 w-20 items-center justify-center rounded-full bg-primary/20">
                <CheckCircle2 size={48} className="text-primary" />
              </div>
              <h2 className="mb-2 text-2xl font-bold">Payment Confirmed!</h2>
              <p className="text-muted">Your payment was verified automatically.</p>
              {order.utr_or_ref && (
                <p className="mt-3 font-mono text-xs text-muted">Ref {order.utr_or_ref}</p>
              )}
            </motion.div>
          ) : status === "rejected" ? (
            <div className="flex flex-col items-center py-10 text-center">
              <div className="mb-6 flex h-20 w-20 items-center justify-center rounded-full bg-red-500/15">
                <XCircle size={48} className="text-red-500" />
              </div>
              <h2 className="mb-2 text-2xl font-bold">Payment Cancelled</h2>
              <p className="text-muted">
                The reserved amount has been released and is available to other payers.
              </p>
            </div>
          ) : expired ? (
            <div className="flex flex-col items-center py-10 text-center">
              <div className="mb-6 flex h-20 w-20 items-center justify-center rounded-full bg-orange-500/15">
                <AlertCircle size={48} className="text-orange-500" />
              </div>
              <h2 className="mb-2 text-2xl font-bold">Payment Window Expired</h2>
              <p className="text-muted">The reserved amount has been released.</p>
            </div>
          ) : (
            <>
              <div className="mb-5 w-full rounded-2xl border border-amber-500/20 bg-amber-500/10 p-3 text-center text-[11px] font-medium text-amber-300">
                Pay the exact amount shown (including paise) for automatic confirmation.
              </div>

              <div className="mb-6 rounded-3xl bg-white p-4 emerald-glow">
                <QRCodeSVG value={order.upi_uri} size={196} level="M" />
              </div>

              <p className="mb-6 text-center text-sm text-muted">
                Scan with GPay, PhonePe, Paytm or any UPI app
              </p>

              <button
                type="button"
                onClick={copyUpiId}
                className="mb-6 flex items-center gap-2 rounded-full border border-border bg-background px-4 py-2 font-mono text-xs text-muted transition-colors hover:text-text"
              >
                <span>{order.upi_id || "Personal UPI ID"}</span>
                <Copy size={13} />
                {copied && <span className="font-sans font-bold text-primary">Copied</span>}
              </button>

              <a
                href={order.upi_uri}
                className="flex w-full items-center justify-center gap-2 rounded-2xl bg-primary py-4 font-bold text-background emerald-glow"
              >
                <Smartphone size={20} />
                <span>Open in UPI App</span>
              </a>

              <div className="mt-4 w-full rounded-2xl border border-border bg-background p-4 text-xs text-muted">
                <div className="flex items-center justify-between border-b border-border pb-2">
                  <span>Exact amount to pay</span>
                  <span className="font-mono font-bold text-text">{formattedAmount}</span>
                </div>
                <div className="flex items-center justify-between pt-2">
                  <span>Reserved until</span>
                  <span className="font-mono font-bold text-text">{formatTime(secondsLeft)}</span>
                </div>
              </div>

              <button
                type="button"
                onClick={cancelPayment}
                disabled={cancelling}
                className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl border border-red-500/20 bg-red-500/10 py-3 text-sm font-bold text-red-400 transition-colors hover:bg-red-500/20 disabled:opacity-60"
              >
                {cancelling ? (
                  <Loader2 size={16} className="animate-spin" />
                ) : (
                  <XCircle size={16} />
                )}
                Cancel / Reject Payment
              </button>

              <p className="mt-3 text-center text-[11px] text-muted">
                This page updates automatically once the payment email is detected.
              </p>

              {error && (
                <p className="mt-3 w-full rounded-xl border border-red-500/20 bg-red-500/10 p-3 text-center text-xs text-red-400">
                  {error}
                </p>
              )}
            </>
          )}
        </div>
      </motion.div>
    </div>
  );
}
