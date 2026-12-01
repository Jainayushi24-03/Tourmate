"use client";

import { useState, type FormEvent } from "react";

import { Brand } from "@/components/Brand";
import {
  ActivityIcon,
  LockIcon,
  MapPinIcon,
  SirenIcon,
} from "@/components/Icons";
import { DEMO_ACCOUNTS, DEMO_PASSWORD } from "@/lib/constants";
import { postJson } from "@/lib/client-api";
import type { SessionUser } from "@/lib/types";

interface LoginScreenProps {
  onSuccess: (user: SessionUser) => void;
}

export function LoginScreen({ onSuccess }: LoginScreenProps) {
  const [email, setEmail] = useState<string>(DEMO_ACCOUNTS[0].email);
  const [password, setPassword] = useState<string>(DEMO_PASSWORD);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSubmitting(true);

    try {
      const result = await postJson<{ user: SessionUser }>("/api/auth/login", {
        email,
        password,
      });
      onSuccess(result.user);
    } catch (caught) {
      setError(
        caught instanceof Error ? caught.message : "Unable to sign in right now.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="login-page">
      <section className="login-hero">
        <Brand />
        <div className="hero-copy">
          <span className="eyebrow pill pill-info">
            <span className="pill-dot" /> Location-based safety
          </span>
          <h1>
            Safety that moves
            <br />
            <span>with you.</span>
          </h1>
          <p>
            TourMate monitors location, detects geo-fence events and puts an
            emergency alert in front of a responder in seconds.
          </p>
        </div>

        <div className="hero-features">
          <div className="feature-item">
            <span className="feature-icon"><MapPinIcon /></span>
            <div><strong>Live location</strong><small>Periodic, battery-aware updates</small></div>
          </div>
          <div className="feature-item">
            <span className="feature-icon"><ActivityIcon /></span>
            <div><strong>Geo-fence monitoring</strong><small>Automatic danger-zone alerts</small></div>
          </div>
          <div className="feature-item">
            <span className="feature-icon"><SirenIcon /></span>
            <div><strong>One-step SOS</strong><small>Fast, confirmed emergency flow</small></div>
          </div>
        </div>

        <div className="hero-footnote">
          <LockIcon />
          <span>Demo app · HTTP-only sessions · role-based access</span>
        </div>
      </section>

      <section className="login-panel">
        <div className="login-card">
          <div className="login-card-head">
            <span className="login-kicker">Welcome back</span>
            <h2>Sign in to TourMate</h2>
            <p>Choose a demo role to explore the tourist or responder flow.</p>
          </div>

          <div className="demo-switch" role="group" aria-label="Demo accounts">
            {DEMO_ACCOUNTS.map((account) => {
              const active = email === account.email;
              return (
                <button
                  key={account.email}
                  type="button"
                  className={`demo-chip ${active ? "active" : ""}`.trim()}
                  onClick={() => {
                    setEmail(account.email);
                    setPassword(DEMO_PASSWORD);
                    setError("");
                  }}
                >
                  <span>{account.label}</span>
                  <small>{account.name}</small>
                </button>
              );
            })}
          </div>

          <form onSubmit={handleSubmit} className="login-form">
            <label className="field">
              <span>Email address</span>
              <input
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                autoComplete="username"
                required
              />
            </label>

            <label className="field">
              <span>Password</span>
              <input
                type="password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                autoComplete="current-password"
                required
              />
            </label>

            {error && <div className="form-error" role="alert">{error}</div>}

            <button className="primary-button full" type="submit" disabled={submitting}>
              {submitting ? "Signing in…" : "Continue"}
            </button>
          </form>

          <p className="demo-hint">
            Demo password: <code>{DEMO_PASSWORD}</code>
          </p>
        </div>
      </section>
    </main>
  );
}
