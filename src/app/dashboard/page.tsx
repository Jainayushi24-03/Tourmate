"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { AppShell } from "@/components/AppShell";
import { Brand } from "@/components/Brand";
import { ResponderDashboard } from "@/components/ResponderDashboard";
import { TouristDashboard } from "@/components/TouristDashboard";
import { apiFetch } from "@/lib/client-api";
import type { SessionUser } from "@/lib/types";

export default function DashboardPage() {
  const router = useRouter();
  const [user, setUser] = useState<SessionUser | null>(null);
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    let active = true;
    apiFetch<{ user: SessionUser }>("/api/auth/session")
      .then((result) => {
        if (!active) return;
        setUser(result.user);
        setChecking(false);
      })
      .catch(() => {
        if (active) router.replace("/");
      });
    return () => {
      active = false;
    };
  }, [router]);

  if (checking || !user) {
    return (
      <div className="loading-screen">
        <Brand />
        <div className="loader" />
        <p>Preparing your console…</p>
      </div>
    );
  }

  return (
    <AppShell user={user}>
      {user.role === "tourist" ? (
        <TouristDashboard user={user} />
      ) : (
        <ResponderDashboard user={user} />
      )}
    </AppShell>
  );
}
