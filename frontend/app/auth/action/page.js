"use client";

import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  applyActionCode,
  confirmPasswordReset,
  verifyPasswordResetCode,
} from "firebase/auth";
import { CheckCircle2, KeyRound, LoaderCircle, MailCheck, ShieldAlert } from "lucide-react";
import { auth } from "@/firebase";

function AuthActionContent() {
  const searchParams = useSearchParams();
  const mode = searchParams.get("mode") || "";
  const oobCode = searchParams.get("oobCode") || "";

  const [newPassword, setNewPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");

  async function handleVerifyEmail() {
    if (busy || !oobCode) return;
    setBusy(true);
    setError("");
    try {
      await applyActionCode(auth, oobCode);
      setDone(true);
    } catch (err) {
      setError(
        err?.code === "auth/expired-action-code" || err?.code === "auth/invalid-action-code"
          ? "This verification link has expired or was already used. Request a new one from your Profile page."
          : err?.message || "Could not verify email."
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleResetPassword(e) {
    e.preventDefault();
    if (busy || !oobCode) return;
    setBusy(true);
    setError("");
    try {
      await verifyPasswordResetCode(auth, oobCode);
      await confirmPasswordReset(auth, oobCode, newPassword);
      setDone(true);
    } catch (err) {
      setError(
        err?.code === "auth/expired-action-code" || err?.code === "auth/invalid-action-code"
          ? "This password reset link has expired or was already used. Request a new reset link from Sign In."
          : err?.message || "Could not reset password."
      );
    } finally {
      setBusy(false);
    }
  }

  if (!oobCode || (mode !== "verifyEmail" && mode !== "resetPassword")) {
    return (
      <section className="mx-auto max-w-md rounded-2xl border border-glass-border bg-card p-8 text-center shadow-xl">
        <ShieldAlert className="mx-auto mb-3 h-10 w-10 text-accent" />
        <h1 className="text-xl font-bold text-primary">Invalid Action Link</h1>
        <p className="mt-2 text-sm text-secondary">
          This link is missing required parameters. Please request a fresh email from your Profile or Sign In dialog.
        </p>
        <Link
          href="/profile"
          className="mt-5 inline-flex rounded-xl bg-accent px-5 py-2.5 text-sm font-bold text-white hover:bg-accent-hover"
        >
          Go to Profile
        </Link>
      </section>
    );
  }

  if (done) {
    return (
      <section className="mx-auto max-w-md rounded-2xl border border-glass-border bg-card p-8 text-center shadow-xl">
        <CheckCircle2 className="mx-auto mb-3 h-12 w-12 text-success" />
        <h1 className="text-xl font-bold text-primary">
          {mode === "verifyEmail" ? "Email Verified" : "Password Updated"}
        </h1>
        <p className="mt-2 text-sm text-secondary">
          {mode === "verifyEmail"
            ? "Your email address is now verified. You can return to your profile."
            : "Your password has been updated. You can now sign in with your new password."}
        </p>
        <Link
          href="/profile"
          className="mt-5 inline-flex rounded-xl bg-accent px-5 py-2.5 text-sm font-bold text-white hover:bg-accent-hover"
        >
          Continue to Saffron Store
        </Link>
      </section>
    );
  }

  return (
    <section className="mx-auto max-w-md rounded-2xl border border-glass-border bg-card p-8 shadow-xl">
      {mode === "verifyEmail" ? (
        <div className="text-center">
          <MailCheck className="mx-auto mb-3 h-11 w-11 text-accent" />
          <h1 className="text-xl font-bold text-primary">Confirm Email Verification</h1>
          <p className="mt-2 text-sm text-secondary">
            Click the button below to verify your email address for Saffron Game Store.
          </p>
          {error && (
            <p role="alert" className="mt-4 rounded-lg border border-danger/40 bg-danger/10 p-3 text-xs text-danger">
              {error}
            </p>
          )}
          <button
            type="button"
            onClick={handleVerifyEmail}
            disabled={busy}
            className="mt-5 inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-accent py-2.5 text-sm font-bold text-white hover:bg-accent-hover disabled:opacity-60"
          >
            {busy && <LoaderCircle className="h-4 w-4 animate-spin" />}
            Verify Email Address
          </button>
        </div>
      ) : (
        <form onSubmit={handleResetPassword} className="space-y-4">
          <div className="text-center">
            <KeyRound className="mx-auto mb-3 h-11 w-11 text-accent" />
            <h1 className="text-xl font-bold text-primary">Set New Password</h1>
            <p className="mt-1 text-xs text-secondary">
              Enter your new password below (at least 6 characters).
            </p>
          </div>
          <input
            type="password"
            required
            minLength={6}
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            placeholder="New password"
            className="w-full rounded-xl border border-glass-border bg-elevated px-3.5 py-2.5 text-sm text-primary focus:border-accent focus:outline-none"
          />
          {error && (
            <p role="alert" className="rounded-lg border border-danger/40 bg-danger/10 p-3 text-xs text-danger">
              {error}
            </p>
          )}
          <button
            type="submit"
            disabled={busy}
            className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-accent py-2.5 text-sm font-bold text-white hover:bg-accent-hover disabled:opacity-60"
          >
            {busy && <LoaderCircle className="h-4 w-4 animate-spin" />}
            Update Password
          </button>
        </form>
      )}
    </section>
  );
}

export default function AuthActionPage() {
  return (
    <main className="px-4 py-16">
      <Suspense fallback={<div className="mx-auto h-48 max-w-md animate-pulse rounded-2xl bg-card" />}>
        <AuthActionContent />
      </Suspense>
    </main>
  );
}
