"use client";

import { useEffect, useState } from "react";
import {
  Eye,
  EyeOff,
  LoaderCircle,
  Lock,
  Mail,
  User,
  X,
} from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";

export default function AuthModal() {
  const {
    isAuthModalOpen,
    authModalMode,
    closeAuthModal,
    loginWithEmail,
    registerWithEmail,
    sendPasswordReset,
    loginWithGoogle,
    loginWithGoogleRedirect,
  } = useAuth();

  const [mode, setMode] = useState("signin");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");

  useEffect(() => {
    if (isAuthModalOpen) {
      setMode(authModalMode === "signup" ? "signup" : "signin");
      setError("");
      setInfo("");
    }
  }, [isAuthModalOpen, authModalMode]);

  useEffect(() => {
    if (!isAuthModalOpen) return;
    function onKeyDown(e) {
      if (e.key === "Escape" && !busy) {
        closeAuthModal();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isAuthModalOpen, busy, closeAuthModal]);

  if (!isAuthModalOpen) return null;

  async function handleSubmit(e) {
    e.preventDefault();
    if (busy) return;
    setError("");
    setInfo("");
    setBusy(true);

    try {
      if (mode === "signup") {
        await registerWithEmail(email, password, name);
      } else {
        await loginWithEmail(email, password);
      }
      closeAuthModal();
    } catch (err) {
      setError(err?.message || "Authentication failed.");
    } finally {
      setBusy(false);
    }
  }

  async function handleForgotPassword() {
    if (busy) return;
    setError("");
    setInfo("");
    setBusy(true);
    try {
      await sendPasswordReset(email);
      setInfo(
        "Password reset link sent! Check your inbox (and spam folder)."
      );
    } catch (err) {
      setError(err?.message || "Could not send reset email.");
    } finally {
      setBusy(false);
    }
  }

  async function handleGoogle() {
    if (busy) return;
    setError("");
    setInfo("");
    setBusy(true);
    try {
      const user = await loginWithGoogle();
      if (user) {
        closeAuthModal();
      } else {
        setInfo("Redirecting to Google sign-in...");
      }
    } catch (err) {
      if (err?.code === "auth/popup-closed-by-user") {
        setError(
          "Google window closed before completing. Use Email & Password above or tap Redirect Sign-In below."
        );
      } else {
        setError(err?.message || "Google sign-in failed.");
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/75 px-4 py-6 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !busy) closeAuthModal();
      }}
    >
      <div className="relative w-full max-w-md rounded-2xl border border-glass-border bg-card p-6 shadow-2xl">
        <button
          type="button"
          onClick={closeAuthModal}
          disabled={busy}
          aria-label="Close sign-in dialog"
          className="absolute right-4 top-4 rounded-lg p-1.5 text-secondary transition hover:bg-elevated hover:text-primary"
        >
          <X className="h-4 w-4" />
        </button>

        <h2
          id="auth-modal-title"
          className="text-xl font-bold text-primary"
        >
          {mode === "signup" ? "Create your account" : "Sign in to Saffron"}
        </h2>
        <p className="mt-1 text-xs text-secondary">
          Access your orders, wishlist, and instant checkout.
        </p>

        {/* Mode tabs */}
        <div className="mt-4 grid grid-cols-2 gap-1 rounded-xl border border-glass-border bg-elevated p-1">
          <button
            type="button"
            onClick={() => {
              setMode("signin");
              setError("");
              setInfo("");
            }}
            className={`rounded-lg py-2 text-xs font-semibold transition ${
              mode === "signin"
                ? "bg-accent text-white"
                : "text-secondary hover:text-primary"
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => {
              setMode("signup");
              setError("");
              setInfo("");
            }}
            className={`rounded-lg py-2 text-xs font-semibold transition ${
              mode === "signup"
                ? "bg-accent text-white"
                : "text-secondary hover:text-primary"
            }`}
          >
            Create Account
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
          {mode === "signup" && (
            <div>
              <label
                htmlFor="auth-name"
                className="mb-1 block text-xs font-medium text-secondary"
              >
                Full Name
              </label>
              <div className="relative">
                <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-secondary" />
                <input
                  id="auth-name"
                  type="text"
                  autoComplete="name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Your name"
                  className="w-full rounded-xl border border-glass-border bg-elevated py-2.5 pl-9 pr-3 text-sm text-primary placeholder-secondary focus:border-accent focus:outline-none"
                />
              </div>
            </div>
          )}

          <div>
            <label
              htmlFor="auth-email"
              className="mb-1 block text-xs font-medium text-secondary"
            >
              Email Address
            </label>
            <div className="relative">
              <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-secondary" />
              <input
                id="auth-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full rounded-xl border border-glass-border bg-elevated py-2.5 pl-9 pr-3 text-sm text-primary placeholder-secondary focus:border-accent focus:outline-none"
              />
            </div>
          </div>

          <div>
            <div className="mb-1 flex items-center justify-between">
              <label
                htmlFor="auth-password"
                className="text-xs font-medium text-secondary"
              >
                Password
              </label>
              {mode === "signin" && (
                <button
                  type="button"
                  onClick={handleForgotPassword}
                  disabled={busy}
                  className="text-xs font-medium text-accent hover:underline"
                >
                  Forgot password?
                </button>
              )}
            </div>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-secondary" />
              <input
                id="auth-password"
                type={showPassword ? "text" : "password"}
                required
                minLength={6}
                autoComplete={
                  mode === "signup" ? "new-password" : "current-password"
                }
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={
                  mode === "signup" ? "At least 6 characters" : "Enter password"
                }
                className="w-full rounded-xl border border-glass-border bg-elevated py-2.5 pl-9 pr-10 text-sm text-primary placeholder-secondary focus:border-accent focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? "Hide password" : "Show password"}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-secondary hover:text-primary"
              >
                {showPassword ? (
                  <EyeOff className="h-4 w-4" />
                ) : (
                  <Eye className="h-4 w-4" />
                )}
              </button>
            </div>
          </div>

          {error && (
            <p
              role="alert"
              className="rounded-lg border border-danger/40 bg-danger/10 px-3 py-2 text-xs text-danger"
            >
              {error}
            </p>
          )}

          {info && (
            <p
              role="status"
              className="rounded-lg border border-success/40 bg-success/10 px-3 py-2 text-xs text-success"
            >
              {info}
            </p>
          )}

          <button
            type="submit"
            disabled={busy}
            className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-accent py-2.5 text-sm font-bold text-white transition hover:bg-accent-hover disabled:opacity-60"
          >
            {busy && <LoaderCircle className="h-4 w-4 animate-spin" />}
            {mode === "signup" ? "Create Account" : "Sign In"}
          </button>
        </form>

        <div className="my-4 flex items-center gap-3">
          <div className="h-px flex-1 bg-glass-border" />
          <span className="text-[11px] uppercase tracking-wider text-secondary">
            or
          </span>
          <div className="h-px flex-1 bg-glass-border" />
        </div>

        <button
          type="button"
          onClick={handleGoogle}
          disabled={busy}
          className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-glass-border bg-elevated py-2.5 text-sm font-semibold text-primary transition hover:border-accent disabled:opacity-60"
        >
          <span>Continue with Google</span>
        </button>

        <button
          type="button"
          onClick={() => loginWithGoogleRedirect?.()}
          disabled={busy}
          className="mt-2 w-full text-center text-xs text-secondary hover:text-accent"
        >
          Having popup issues? Use Google Redirect Sign-In
        </button>
      </div>
    </div>
  );
}
