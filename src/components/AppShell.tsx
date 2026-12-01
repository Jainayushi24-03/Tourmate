"use client";

import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";

import { Brand } from "@/components/Brand";
import { LogoutIcon, RadioIcon, UserIcon } from "@/components/Icons";
import { apiFetch } from "@/lib/client-api";
import type { SessionUser } from "@/lib/types";

interface AppShellProps {
  user: SessionUser;
  children: ReactNode;
}

export function AppShell({ user, children }: AppShellProps) {
  const router = useRouter();
  const [signingOut, setSigningOut] = useState(false);

  const initials = user.name
    .split(" ")
    .map((part) => part[0])
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase();

  async function handleLogout() {
    setSigningOut(true);
    try {
      await apiFetch("/api/auth/logout", { method: "POST" });
      router.replace("/");
    } catch {
      setSigningOut(false);
    }
  }

  return (
    <div className="app-shell">
      <header className="app-header">
        <div className="header-inner">
          <Brand compact />
          <div className="header-right">
            <span className="live-chip">
              <RadioIcon /> Live demo
            </span>
            <span className="role-chip">{user.role}</span>
            <div className="user-chip">
              <span className="avatar">{initials}</span>
              <span className="user-meta">
                <strong>{user.name}</strong>
                <small>{user.email}</small>
              </span>
            </div>
            <button
              type="button"
              className="icon-button"
              onClick={handleLogout}
              disabled={signingOut}
              aria-label="Sign out"
              title="Sign out"
            >
              {signingOut ? <UserIcon /> : <LogoutIcon />}
            </button>
          </div>
        </div>
      </header>

      <main className="app-main">{children}</main>

      <footer className="app-footer">
        <span>TourMate · Near-real-time tourist safety demo</span>
        <span>Local JSON store · Replace with a transactional database in production</span>
      </footer>
    </div>
  );
}
