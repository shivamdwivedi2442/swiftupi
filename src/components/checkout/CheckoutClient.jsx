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
  RefreshCw,
  ShieldCheck,
  Smartphone,
  XCircle,
} from "lucide-react";

function formatAmount(amount, currency = "INR") {
  return `${currency === "INR" ? "₹" : `${currency} `}${Number(amount).toLocaleString("en-IN", {
    maximumFractionDigits: 2,
  })}`;
}

function formatTime(totalSeconds) {
  const safe = Math.max(0, totalSeconds);
  const minutes = Math.floor(safe / 60);
  const seconds = safe % 60;
  return `${minutes}:${seconds.toString().padStart(2, "0")}`;
}

function statusLabel(status) {
  if (status === "PAID") return "Paid";
  if (status === "FAILED") return "Failed";
  if (status === "EXPIRED") return "Expired";
  return "Awaiting payment";
}

export default function CheckoutClient({ order }) {
  const [status, setStatus] = useState(order.status);
  const [utr, setUtr] = useState(order.utr || "");
  const [utrInput, setUtrInput] = useState("");
  const [secondsLeft, setSecondsLeft] = useState(() =>
    Math.max(0, Math.floor((new Date(order.expires_at).getTime() - Date.now()) / 1000)),
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [copied, setCopied] = useState(false);

  const redirectUrl = order.redirect_url || order.callback_url;
  const expired = status === "EXPIRED" || (status === "PENDING" && secondsLeft <= 0);
  const isFinal = status === "PAID" || status === "FAILED";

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
    if (isFinal) return;
    let active = true;

    const poll = async () => {
      try {
        const response = await fetch(`/api/v1/orders/${order.id}/status`, {
          cache: "no-store",
        });
        if (!response.ok) return;
        const data = await response.json();
        if (active && data.status) {
          setStatus(data.status);
          if (data.status === "PAID" && data.utr) setUtr(data.utr);
        }
      } catch {
        // Network hiccups are ignored; the next poll retries.
      }
    };

    const timer = setInterval(poll, 4000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [isFinal, order.id]);

  useEffect(() => {
    if (!isFinal || !redirectUrl) return;
    const timer = setTimeout(() => {
      window.location.assign(redirectUrl);
    }, 2200);
    return () => clearTimeout(timer);
  }, [isFinal, redirectUrl]);

  const formattedAmount = useMemo(
    () => formatAmount(order.amount, order.currency),
    [order.amount, order.currency],
  );

  const submitUtr = async (event) => {
    event.preventDefault();
    setError("");
    setNotice("");

    const clean = utrInput.replace(/\D/g, "").slice(0, 12);
    if (!/^\d{12}$/.test(clean)) {
      setError("Enter the 12-digit UTR from your UPI app.");
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch(`/api/v1/orders/${order.id}/submit-utr`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ utr: clean }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(data.error || "Could not submit UTR. Please try again.");
        return;
      }
      setUtr(data.utr || clean);
      setUtrInput("");
      setNotice("UTR submitted. Your payment is awaiting confirmation.");
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const copyUpiId = async () => {
    if (!order.merchant_upi_id) return;
    try {
      await navigator.clipboard.writeText(order.merchant_upi_id);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setError("Could not copy the UPI ID.");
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
              <ShieldCheck size={14} className="text-primary" /> Secure Checkout
            </span>
            <span
              className={`flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-mono font-bold ${
                status === "PAID"
                  ? "border-emerald-500/20 bg-emerald-500/10 text-emerald-500"
                  : status === "FAILED"
                    ? "border-red-500/20 bg-red-500/10 text-red-500"
                    : "border-orange-500/20 bg-orange-500/10 text-orange-500"
              }`}
            >
              <Clock size={14} />
              {status === "PAID" ? "PAID" : expired ? "EXPIRED" : formatTime(secondsLeft)}
            </span>
          </div>

          <h1 className="mb-1 text-4xl font-bold">{formattedAmount}</h1>
          <p className="text-sm text-muted">
            Paying to <span className="font-medium text-text">{order.merchant_name}</span>
          </p>
          <p className="mt-1 text-xs text-muted">
            Order <span className="font-mono text-text">{order.order_id}</span>
          </p>
        </div>

        <div className="flex flex-col items-center p-8">
          {status === "PAID" ? (
            <motion.div
              initial={{ scale: 0.85, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              className="flex flex-col items-center py-10 text-center"
            >
              <div className="mb-6 flex h-20 w-20 items-center justify-center rounded-full bg-primary/20">
                <CheckCircle2 size={48} className="text-primary" />
              </div>
              <h2 className="mb-2 text-2xl font-bold">Payment Successful!</h2>
              <p className="text-muted">
                {redirectUrl ? "Redirecting you back to the merchant..." : "You can close this window."}
              </p>
              {utr && <p className="mt-3 font-mono text-xs text-muted">UTR {utr}</p>}
            </motion.div>
          ) : status === "FAILED" ? (
            <div className="flex flex-col items-center py-10 text-center">
              <div className="mb-6 flex h-20 w-20 items-center justify-center rounded-full bg-red-500/15">
                <XCircle size={48} className="text-red-500" />
              </div>
              <h2 className="mb-2 text-2xl font-bold">Payment Not Confirmed</h2>
              <p className="text-muted">
                {redirectUrl ? "Redirecting you back to the merchant..." : "Please contact the merchant."}
              </p>
            </div>
          ) : expired ? (
            <div className="flex flex-col items-center py-10 text-center">
              <div className="mb-6 flex h-20 w-20 items-center justify-center rounded-full bg-orange-500/15">
                <AlertCircle size={48} className="text-orange-500" />
              </div>
              <h2 className="mb-2 text-2xl font-bold">Payment Window Expired</h2>
              <p className="text-muted">Ask the merchant to create a new payment order.</p>
            </div>
          ) : (
            <>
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
                <span>{order.merchant_upi_id || "Merchant UPI ID"}</span>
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

              <div className="mt-8 w-full">
                <div className="mb-3 flex items-center justify-between">
                  <h3 className="text-sm font-bold">Already paid?</h3>
                  <span className="text-[10px] font-bold uppercase tracking-widest text-muted">
                    {statusLabel(status)}
                  </span>
                </div>

                {utr ? (
                  <div className="rounded-2xl border border-emerald-500/20 bg-emerald-500/5 p-4 text-sm">
                    <p className="font-semibold text-emerald-500">UTR submitted</p>
                    <p className="mt-1 font-mono text-xs text-muted">{utr}</p>
                    <p className="mt-2 text-xs text-muted">
                      We are verifying the credit with the merchant. This page will update
                      automatically.
                    </p>
                  </div>
                ) : (
                  <form onSubmit={submitUtr} className="space-y-3">
                    <input
                      inputMode="numeric"
                      pattern="[0-9]*"
                      maxLength={12}
                      value={utrInput}
                      onChange={(event) =>
                        setUtrInput(event.target.value.replace(/\D/g, "").slice(0, 12))
                      }
                      placeholder="Enter 12-digit UTR"
                      className="w-full rounded-xl border border-border bg-background px-4 py-3 font-mono text-sm outline-none transition-colors focus:border-primary"
                    />
                    <button
                      type="submit"
                      disabled={submitting}
                      className="flex w-full items-center justify-center gap-2 rounded-xl border border-primary/20 bg-primary/10 py-3 text-sm font-bold text-primary transition-colors hover:bg-primary/20 disabled:opacity-60"
                    >
                      {submitting ? (
                        <Loader2 size={16} className="animate-spin" />
                      ) : (
                        <RefreshCw size={16} />
                      )}
                      Submit UTR
                    </button>
                    <p className="text-center text-[11px] text-muted">
                      Find the UTR / reference number in your UPI app payment details.
                    </p>
                  </form>
                )}

                {notice && (
                  <p className="mt-3 rounded-xl border border-emerald-500/20 bg-emerald-500/10 p-3 text-xs text-emerald-400">
                    {notice}
                  </p>
                )}
                {error && (
                  <p className="mt-3 rounded-xl border border-red-500/20 bg-red-500/10 p-3 text-xs text-red-400">
                    {error}
                  </p>
                )}
              </div>
            </>
          )}
        </div>
      </motion.div>
    </div>
  );
}
