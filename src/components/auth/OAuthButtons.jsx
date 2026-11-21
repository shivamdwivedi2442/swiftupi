"use client";

import { useState } from "react";
import { Github, Chrome, Loader2 } from "lucide-react";
import { getSupabaseBrowser } from "@/lib/supabase/client";

export default function OAuthButtons({ beforeOAuth, onError }) {
  const [busy, setBusy] = useState("");

  const start = async (provider) => {
    setBusy(provider);
    onError?.("");
    try {
      if (beforeOAuth) {
        const allowed = await beforeOAuth();
        if (!allowed) {
          setBusy("");
          return;
        }
      }

      const supabase = getSupabaseBrowser();
      const { error } = await supabase.auth.signInWithOAuth({
        provider,
        options: {
          redirectTo: `${window.location.origin}/auth/callback?next=/dashboard`,
        },
      });
      if (error) throw error;
    } catch (error) {
      onError?.(error instanceof Error ? error.message : "OAuth sign-in failed");
      setBusy("");
    }
  };

  return (
    <div className="grid grid-cols-2 gap-3">
      <button
        type="button"
        onClick={() => start("google")}
        disabled={Boolean(busy)}
        className="flex items-center justify-center gap-2 rounded-xl border border-border bg-background py-3 text-sm font-bold transition-colors hover:border-primary/40 disabled:opacity-60"
      >
        {busy === "google" ? <Loader2 size={16} className="animate-spin" /> : <Chrome size={16} />}
        Google
      </button>
      <button
        type="button"
        onClick={() => start("github")}
        disabled={Boolean(busy)}
        className="flex items-center justify-center gap-2 rounded-xl border border-border bg-background py-3 text-sm font-bold transition-colors hover:border-primary/40 disabled:opacity-60"
      >
        {busy === "github" ? <Loader2 size={16} className="animate-spin" /> : <Github size={16} />}
        GitHub
      </button>
    </div>
  );
}
