"use client";

import Link from "next/link";
import { ShieldCheck } from "lucide-react";

export default function AuthShell({ title, subtitle, children, footer }) {
  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden px-6 py-12">
      <div className="pointer-events-none absolute left-1/2 top-0 -z-10 h-96 w-full max-w-3xl -translate-x-1/2 rounded-full bg-primary/10 blur-[120px]" />
      <div className="w-full max-w-md rounded-3xl border border-border bg-card p-8 shadow-2xl">
        <Link href="/" className="mb-7 flex items-center justify-center gap-2">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary emerald-glow">
            <ShieldCheck size={19} className="text-background" />
          </span>
          <span className="text-lg font-bold tracking-tight">SwiftUPI</span>
        </Link>
        <div className="mb-7 text-center">
          <h1 className="text-3xl font-bold">{title}</h1>
          <p className="mt-2 text-sm text-muted">{subtitle}</p>
        </div>
        {children}
        {footer && <div className="mt-6 text-center text-sm text-muted">{footer}</div>}
      </div>
    </div>
  );
}

