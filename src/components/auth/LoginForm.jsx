"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { KeyRound, Loader2, Lock, Mail } from "lucide-react";
import AuthShell from "./AuthShell";
import OAuthButtons from "./OAuthButtons";
import TurnstileBox from "./TurnstileBox";
import { getSupabaseBrowser } from "@/lib/supabase/client";

export default function LoginForm({ initialError = "" }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [turnstileToken, setTurnstileToken] = useState("");
  const [resetKey, setResetKey] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(initialError);
  const [notice, setNotice] = useState("");
  const [needsOtp, setNeedsOtp] = useState(false);
  const [otp, setOtp] = useState("");
  const [otpToken, setOtpToken] = useState("");
  const [otpResetKey, setOtpResetKey] = useState(0);
  const [otpLoading, setOtpLoading] = useState(false);
  const [resending, setResending] = useState(false);

  const finish = () => {
    if (typeof window !== "undefined") {
      window.location.assign("/dashboard");
      return;
    }
    router.replace("/dashboard");
    router.refresh();
  };

  useEffect(() => {
    if (typeof window === "undefined") return;
    const hash = window.location.hash;
    if (!hash) return;

    const params = new URLSearchParams(hash.replace(/^#/, ""));
    const hashError = params.get("error_description") || params.get("error");
    if (hashError) {
      setError(hashError);
      window.history.replaceState(null, "", window.location.pathname + window.location.search);
      return;
    }

    const accessToken = params.get("access_token");
    if (!accessToken) return;

    let active = true;
    (async () => {
      try {
        const supabase = getSupabaseBrowser();
        const { error: sessionError } = await supabase.auth.setSession({
          access_token: accessToken,
          refresh_token: params.get("refresh_token") || "",
        });
        if (sessionError) throw sessionError;
        if (!active) return;
        window.history.replaceState(null, "", window.location.pathname + window.location.search);
        window.location.assign("/dashboard");
      } catch (sessionError) {
        if (active) {
          setError(sessionError instanceof Error ? sessionError.message : "OAuth sign-in failed");
        }
      }
    })();

    return () => {
      active = false;
    };
  }, []);

  const verifyForOAuth = async () => {
    if (!turnstileToken) {
      setError("Complete the Turnstile verification before continuing with OAuth.");
      return false;
    }
    const response = await fetch("/api/auth/turnstile", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ turnstileToken }),
    });
    if (!response.ok) {
      const data = await response.json().catch(() => ({}));
      setError(data.error || "Turnstile verification failed.");
      setTurnstileToken("");
      setResetKey((value) => value + 1);
      return false;
    }
    return true;
  };

  const submitPassword = async (event) => {
    event.preventDefault();
    setLoading(true);
    setError("");
    setNotice("");

    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password, turnstileToken }),
      });
      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        setTurnstileToken("");
        setResetKey((value) => value + 1);
        if (data.code === "EMAIL_NOT_VERIFIED") {
          setNeedsOtp(true);
          await requestOtp();
          return;
        }
        setError(data.error || "Login failed");
        return;
      }

      finish();
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const verifyOtp = async (event) => {
    event.preventDefault();
    setOtpLoading(true);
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
          turnstileToken: otpToken,
        }),
      });
      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        setError(data.error || "Invalid or expired OTP");
        setOtpToken("");
        setOtpResetKey((value) => value + 1);
        return;
      }

      if (data.signedIn === false) {
        router.replace("/login?verified=1");
        router.refresh();
        return;
      }

      finish();
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setOtpLoading(false);
    }
  };

  const requestOtp = async () => {
    setResending(true);
    setError("");
    setNotice("");

    try {
      const response = await fetch("/api/auth/resend-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, turnstileToken: otpToken }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(data.error || "Could not resend OTP");
        return false;
      }
      setOtp("");
      setNotice("A new 6-digit OTP has been sent to your email.");
      setOtpToken("");
      setOtpResetKey((value) => value + 1);
      return true;
    } catch {
      setError("Network error. Please try again.");
      return false;
    } finally {
      setResending(false);
    }
  };

  return (
    <AuthShell
      title={needsOtp ? "Verify Your Email OTP" : "Welcome back"}
      subtitle={
        needsOtp
          ? `Enter the 6-digit code we sent to ${email}`
          : "Sign in to your SwiftUPI merchant workspace"
      }
      footer={
        <>
          New to SwiftUPI?{" "}
          <Link href="/signup" className="font-bold text-primary hover:underline">
            Create an account
          </Link>
        </>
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

      {needsOtp ? (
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

          <TurnstileBox key={otpResetKey} onToken={setOtpToken} resetKey={otpResetKey} />

          <button
            type="submit"
            disabled={otpLoading}
            className="flex w-full items-center justify-center rounded-xl bg-primary py-3 font-bold text-background emerald-glow disabled:opacity-60"
          >
            {otpLoading ? <Loader2 className="animate-spin" size={20} /> : "Verify & Sign In"}
          </button>

          <div className="flex items-center justify-between text-xs">
            <button
              type="button"
              onClick={requestOtp}
              disabled={resending}
              className="font-bold text-primary hover:underline disabled:opacity-60"
            >
              {resending ? "Sending..." : "Resend OTP"}
            </button>
            <button
              type="button"
              onClick={() => setNeedsOtp(false)}
              className="text-muted hover:text-text"
            >
              Back to password
            </button>
          </div>
        </form>
      ) : (
        <>
          <form onSubmit={submitPassword} className="space-y-4">
            <div>
              <label className="mb-1.5 block text-sm font-medium text-muted">Email address</label>
              <div className="relative">
                <Mail className="absolute left-3 top-1/2 -translate-y-1/2 text-muted" size={18} />
                <input
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  className="w-full rounded-xl border border-border bg-background py-3 pl-10 pr-4 outline-none focus:border-primary"
                  placeholder="you@company.com"
                />
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-medium text-muted">Password</label>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 text-muted" size={18} />
                <input
                  type="password"
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  className="w-full rounded-xl border border-border bg-background py-3 pl-10 pr-4 outline-none focus:border-primary"
                  placeholder="••••••••"
                />
              </div>
            </div>

            <TurnstileBox key={resetKey} onToken={setTurnstileToken} resetKey={resetKey} />

            <button
              type="submit"
              disabled={loading}
              className="flex w-full items-center justify-center rounded-xl bg-primary py-3 font-bold text-background emerald-glow disabled:opacity-60"
            >
              {loading ? <Loader2 className="animate-spin" size={20} /> : "Sign In"}
            </button>
          </form>

          <div className="my-6 flex items-center gap-3 text-[10px] font-bold uppercase tracking-widest text-muted">
            <span className="h-px flex-1 bg-border" /> or continue with <span className="h-px flex-1 bg-border" />
          </div>

          <OAuthButtons beforeOAuth={verifyForOAuth} onError={setError} />
        </>
      )}
    </AuthShell>
  );
}
