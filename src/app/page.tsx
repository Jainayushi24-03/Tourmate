"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { Brand } from "@/components/Brand";
import { LoginScreen } from "@/components/LoginScreen";
import { apiFetch } from "@/lib/client-api";
import type { SessionUser } from "@/lib/types";

export default function HomePage() {
  const router = useRouter();
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    let active = true;
    apiFetch<{ user: SessionUser }>("/api/auth/session")
      .then(() => {
        if (active) router.replace("/dashboard");
      })
      .catch(() => {
        if (active) setChecking(false);
      });
    return () => {
      active = false;
    };
  }, [router]);

  if (checking) {
    return (
      <div className="loading-screen">
        <Brand />
        <div className="loader" />
        <p>Checking your session…</p>
      </div>
    );
  }

  return <LoginScreen onSuccess={() => router.push("/dashboard")} />;
}
