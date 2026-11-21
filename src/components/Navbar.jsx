"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ChevronDown,
  LayoutDashboard,
  Loader2,
  LogOut,
  Shield,
  ShieldCheck,
  User,
  Zap,
} from "lucide-react";

const roleLabels = {
  user: "User",
  employee: "Employee",
  super_admin: "Super Admin",
};

function roleBadgeClass(role) {
  if (role === "super_admin") return "border-primary/30 bg-primary/10 text-primary";
  if (role === "employee") return "border-cyan-500/30 bg-cyan-500/10 text-cyan-400";
  return "border-border bg-background text-muted";
}

export default function Navbar({ user, profile }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const menuRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const onPointerDown = (event) => {
      if (menuRef.current && !menuRef.current.contains(event.target)) setOpen(false);
    };
    const onKeyDown = (event) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const logout = async () => {
    setSigningOut(true);
    try {
      await fetch("/api/auth/signout", { method: "POST" });
    } finally {
      setOpen(false);
      router.replace("/login");
      router.refresh();
    }
  };

  const displayName = profile?.full_name || user?.email?.split("@")[0] || "Account";
  const role = profile?.role || "user";
  const isStaff = role === "employee" || role === "super_admin";
  const initials = String(displayName)
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");

  return (
    <header className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between px-6">
      <Link href="/" className="flex items-center space-x-2">
        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary emerald-glow">
          <Zap size={20} className="fill-current text-background" />
        </span>
        <span className="text-xl font-bold tracking-tighter">SwiftUPI</span>
      </Link>

      {user ? (
        <nav className="flex items-center gap-3 text-sm">
          <Link
            href="/dashboard"
            className="hidden items-center gap-2 rounded-lg border border-border bg-card px-4 py-2 font-bold text-text transition-colors hover:border-primary/40 sm:flex"
          >
            <LayoutDashboard size={15} />
            Dashboard
          </Link>

          <div className="relative" ref={menuRef}>
            <button
              type="button"
              onClick={() => setOpen((value) => !value)}
              aria-haspopup="menu"
              aria-expanded={open}
              className="flex items-center gap-2 rounded-full border border-border bg-card py-1.5 pl-1.5 pr-3 transition-colors hover:border-primary/40"
            >
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-primary/15 text-xs font-black text-primary">
                {initials || <User size={14} />}
              </span>
              <span className="hidden max-w-[140px] truncate font-bold sm:block">{displayName}</span>
              <ChevronDown
                size={15}
                className={`text-muted transition-transform ${open ? "rotate-180" : ""}`}
              />
            </button>

            {open && (
              <div
                role="menu"
                className="absolute right-0 z-50 mt-2 w-72 overflow-hidden rounded-2xl border border-border bg-card shadow-2xl"
              >
                <div className="border-b border-border p-4">
                  <p className="truncate text-sm font-bold">{displayName}</p>
                  <p className="mt-0.5 truncate text-xs text-muted">{profile?.email || user.email}</p>
                  <span
                    className={`mt-3 inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider ${roleBadgeClass(
                      role,
                    )}`}
                  >
                    {isStaff ? <Shield size={11} /> : <User size={11} />}
                    {roleLabels[role] || role}
                  </span>
                </div>

                <div className="p-2">
                  <Link
                    href="/dashboard"
                    onClick={() => setOpen(false)}
                    className="flex items-center gap-2 rounded-xl px-3 py-2.5 text-xs font-bold text-text transition-colors hover:bg-white/5"
                  >
                    <LayoutDashboard size={14} className="text-muted" />
                    Dashboard
                  </Link>
                  {isStaff && (
                    <Link
                      href="/admin"
                      onClick={() => setOpen(false)}
                      className="flex items-center gap-2 rounded-xl px-3 py-2.5 text-xs font-bold text-text transition-colors hover:bg-white/5"
                    >
                      <ShieldCheck size={14} className="text-primary" />
                      Admin console
                    </Link>
                  )}
                  <button
                    type="button"
                    onClick={logout}
                    disabled={signingOut}
                    className="flex w-full items-center gap-2 rounded-xl px-3 py-2.5 text-left text-xs font-bold text-red-400 transition-colors hover:bg-red-500/10 disabled:opacity-60"
                  >
                    {signingOut ? (
                      <Loader2 size={14} className="animate-spin" />
                    ) : (
                      <LogOut size={14} />
                    )}
                    {signingOut ? "Signing out..." : "Logout"}
                  </button>
                </div>
              </div>
            )}
          </div>
        </nav>
      ) : (
        <nav className="flex items-center gap-4 text-sm">
          <Link href="/login" className="font-medium text-muted transition-colors hover:text-text">
            Sign in
          </Link>
          <Link
            href="/signup"
            className="rounded-lg border border-primary/20 bg-primary/10 px-4 py-2 font-bold text-primary transition-all hover:bg-primary/20"
          >
            Create account
          </Link>
        </nav>
      )}
    </header>
  );
}
