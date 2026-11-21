"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { KeyRound, Loader2 } from "lucide-react";
import AuthShell from "./AuthShell";
import TurnstileBox from "./TurnstileBox";

export default function VerifyOtpScreen({ email, onVerified }) {
  const router = useRouter();
  const [otp, setOtp] = useState("");
  const [turnstileToken, setTurnstileToken] = useState("");
  const [resetKey, setResetKey] = useState(0);
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const verifyOtp = async (event) => {
    event.preventDefault();
    setLoading(true);
    setError("");
    setNotice("");

    try {
      const response = await fetch("/api/auth/verify-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email,
          token: otp,
          type: "signup",
          turnstileToken,
        }),
      });
      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        setError(data.error || "Invalid or expired OTP");
        setTurnstileToken("");
        setResetKey((value) => value + 1);
        return;
      }

      onVerified?.(data);
      router.replace("/dashboard");
      router.refresh();
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const resendOtp = async () => {
    setResending(true);
    setError("");
    setNotice("");

    try {
      const response = await fetch("/api/auth/resend-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, turnstileToken }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(data.error || "Could not resend OTP");
        return;
      }
      setOtp("");
      setNotice("A new 6-digit OTP has been sent to your email.");
      setTurnstileToken("");
      setResetKey((value) => value + 1);
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setResending(false);
    }
  };

  const signOut = async () => {
    await fetch("/api/auth/signout", { method: "POST" });
    router.replace("/login");
    router.refresh();
  };

  return (
    <AuthShell
      title="Verify Your Email OTP"
      subtitle={`Enter the 6-digit code sent to ${email}`}
      footer={
        <button
          type="button"
          onClick={signOut}
          className="font-bold text-primary hover:underline"
        >
          Use a different account
        </button>
      }
    >
      {error && (
        <div className="mb-5 rounded-xl border border-red-500/20 bg-red-500/10 p-3 text-sm text-red-400">
          {error}
        </div>
      )}
      {notice && (
        <div className="mb-5 rounded-xl border border-emerald-500/20 bg-emerald-500/10 p-3 text-sm text-emerald-400">
          {notice}
        </div>
      )}

      <form onSubmit={verifyOtp} className="space-y-4">
        <div>
          <label className="mb-1.5 block text-sm font-medium text-muted">
            Email OTP for {email}
          </label>
          <div className="relative">
            <KeyRound className="absolute left-3 top-1/2 -translate-y-1/2 text-muted" size={18} />
            <input
              inputMode="numeric"
              pattern="[0-9]*"
              maxLength={6}
              required
              value={otp}
              onChange={(event) => setOtp(event.target.value.replace(/\D/g, "").slice(0, 6))}
              className="w-full rounded-xl border border-border bg-background py-3 pl-10 pr-4 font-mono tracking-[0.4em] outline-none focus:border-primary"
              placeholder="000000"
            />
          </div>
        </div>

        <TurnstileBox key={resetKey} onToken={setTurnstileToken} resetKey={resetKey} />

        <button
          type="submit"
          disabled={loading}
          className="flex w-full items-center justify-center rounded-xl bg-primary py-3 font-bold text-background emerald-glow disabled:opacity-60"
        >
          {loading ? <Loader2 className="animate-spin" size={20} /> : "Verify & Continue"}
        </button>

        <div className="flex items-center justify-between text-xs">
          <button
            type="button"
            onClick={resendOtp}
            disabled={resending}
            className="font-bold text-primary hover:underline disabled:opacity-60"
          >
            {resending ? "Sending..." : "Resend OTP"}
          </button>
          <span className="text-muted">Code expires in 10 minutes</span>
        </div>
      </form>
    </AuthShell>
  );
}
