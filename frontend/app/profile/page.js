"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Check,
  CheckCircle2,
  ClipboardList,
  Heart,
  HelpCircle,
  KeyRound,
  LoaderCircle,
  LogOut,
  Mail,
  ShieldAlert,
  ShoppingBag,
  User,
} from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useCart } from "@/contexts/CartContext";

const AVATAR_PRESETS = [
  { id: "striker", label: "Saffron Striker", src: "/avatars/avatar-1.svg" },
  { id: "knight", label: "Cyber Knight", src: "/avatars/avatar-2.svg" },
  { id: "ronin", label: "Crimson Ronin", src: "/avatars/avatar-3.svg" },
  { id: "phantom", label: "Neon Phantom", src: "/avatars/avatar-4.svg" },
  { id: "pilot", label: "Apex Pilot", src: "/avatars/avatar-5.svg" },
  { id: "wolf", label: "Shadow Wolf", src: "/avatars/avatar-6.svg" },
];

export default function ProfilePage() {
  const {
    currentUser,
    firebaseUser,
    loading,
    openAuthModal,
    updateUserProfile,
    sendPasswordReset,
    resendVerificationEmail,
    logout,
  } = useAuth();
  const { totalItems } = useCart();

  const [displayName, setDisplayName] = useState("");
  const [selectedAvatar, setSelectedAvatar] = useState("");
  const [saving, setSaving] = useState(false);
  const [securityBusy, setSecurityBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (!currentUser) return;
    setDisplayName(currentUser.displayName || "");
    setSelectedAvatar(currentUser.photoURL || AVATAR_PRESETS[0].src);
  }, [currentUser]);

  if (loading) {
    return (
      <main className="mx-auto max-w-4xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="h-64 animate-pulse rounded-2xl border border-glass-border bg-card" />
      </main>
    );
  }

  if (!currentUser) {
    return (
      <main className="mx-auto max-w-lg px-4 py-16 text-center">
        <section className="rounded-2xl border border-glass-border bg-card p-8 shadow-xl">
          <User className="mx-auto mb-4 h-12 w-12 text-accent" />
          <h1 className="text-2xl font-bold text-primary">
            Sign in to view your profile
          </h1>
          <p className="mt-2 text-sm text-secondary">
            Customize your gaming avatar, display name, and account security.
          </p>
          <button
            type="button"
            onClick={() => openAuthModal?.("signin")}
            className="mt-6 inline-flex cursor-pointer items-center gap-2 rounded-xl bg-accent px-6 py-3 text-sm font-bold text-white transition hover:bg-accent-hover"
          >
            Sign in to continue
          </button>
        </section>
      </main>
    );
  }

  const emailVerified = Boolean(firebaseUser?.emailVerified);
  const wishlistCount = Array.isArray(currentUser.wishlist)
    ? currentUser.wishlist.length
    : 0;

  async function handleSaveProfile(e) {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    setMessage("");
    setError("");
    try {
      await updateUserProfile({
        displayName,
        photoURL: selectedAvatar,
      });
      setMessage("Profile updated! Your avatar and name are saved.");
    } catch (err) {
      setError(err?.message || "Could not update profile.");
    } finally {
      setSaving(false);
    }
  }

  async function handlePasswordReset() {
    if (securityBusy || !currentUser.email) return;
    setSecurityBusy(true);
    setMessage("");
    setError("");
    try {
      await sendPasswordReset(currentUser.email);
      setMessage(
        `Password reset link sent to ${currentUser.email}. Check your inbox.`
      );
    } catch (err) {
      setError(err?.message || "Could not send password reset email.");
    } finally {
      setSecurityBusy(false);
    }
  }

  async function handleResendVerification() {
    if (securityBusy) return;
    setSecurityBusy(true);
    setMessage("");
    setError("");
    try {
      await resendVerificationEmail();
      setMessage("Verification email sent. Check your inbox.");
    } catch (err) {
      setError(err?.message || "Could not send verification email.");
    } finally {
      setSecurityBusy(false);
    }
  }

  return (
    <main className="mx-auto max-w-4xl space-y-8 px-4 py-10 sm:px-6 lg:px-8">
      {/* Header Summary */}
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-glass-border bg-card p-6">
        <div className="flex items-center gap-4">
          <img
            src={selectedAvatar || currentUser.photoURL || AVATAR_PRESETS[0].src}
            alt={displayName || "Profile avatar"}
            className="h-16 w-16 rounded-2xl border border-glass-border bg-elevated object-cover"
          />
          <div>
            <h1 className="text-xl font-bold text-primary sm:text-2xl">
              {currentUser.displayName || "Player"}
            </h1>
            <p className="text-xs text-secondary sm:text-sm">
              {currentUser.email}
            </p>
            <div className="mt-1.5 inline-flex items-center gap-1.5 rounded-full border border-glass-border bg-elevated px-2.5 py-0.5 text-[11px] font-semibold">
              {emailVerified ? (
                <>
                  <CheckCircle2 className="h-3.5 w-3.5 text-success" />
                  <span className="text-success">Verified Account</span>
                </>
              ) : (
                <>
                  <ShieldAlert className="h-3.5 w-3.5 text-accent" />
                  <span className="text-accent">Email Unverified</span>
                </>
              )}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={() => logout?.()}
          className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-danger/40 bg-danger/10 px-4 py-2 text-xs font-semibold text-danger transition hover:bg-danger/20"
        >
          <LogOut className="h-4 w-4" />
          Sign out
        </button>
      </section>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-danger/30 bg-danger/10 p-4 text-sm text-danger"
        >
          {error}
        </div>
      )}
      {message && (
        <div
          role="status"
          className="rounded-xl border border-success/30 bg-success/10 p-4 text-sm text-success"
        >
          {message}
        </div>
      )}

      {/* Avatar Picker & Display Name */}
      <form
        onSubmit={handleSaveProfile}
        className="space-y-6 rounded-2xl border border-glass-border bg-card p-6"
      >
        <div>
          <h2 className="text-lg font-bold text-primary">
            Choose Your Gaming Avatar
          </h2>
          <p className="mt-1 text-xs text-secondary">
            Pick an avatar below and click Save Profile to update your account photo.
          </p>

          <div className="mt-4 grid grid-cols-3 gap-3 sm:grid-cols-6">
            {AVATAR_PRESETS.map((avatar) => {
              const active = selectedAvatar === avatar.src;
              return (
                <button
                  key={avatar.id}
                  type="button"
                  onClick={() => setSelectedAvatar(avatar.src)}
                  aria-pressed={active}
                  className={`group relative flex cursor-pointer flex-col items-center gap-2 rounded-xl border p-3 transition ${
                    active
                      ? "border-accent bg-accent/10"
                      : "border-glass-border bg-background hover:border-accent/60"
                  }`}
                >
                  {active && (
                    <span className="absolute right-1.5 top-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-accent text-white">
                      <Check className="h-2.5 w-2.5" />
                    </span>
                  )}
                  <img
                    src={avatar.src}
                    alt={avatar.label}
                    className="h-14 w-14 rounded-xl object-cover"
                  />
                  <span className="text-center text-[11px] font-medium text-primary">
                    {avatar.label}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="profile-display-name"
              className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-secondary"
            >
              Display Name
            </label>
            <input
              id="profile-display-name"
              type="text"
              required
              maxLength={60}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="Your gamer tag or name"
              className="w-full rounded-xl border border-glass-border bg-background px-3.5 py-2.5 text-sm text-primary focus:border-accent focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-secondary">
              Account Email
            </label>
            <div className="flex items-center gap-2 rounded-xl border border-glass-border bg-elevated px-3.5 py-2.5 text-sm text-secondary">
              <Mail className="h-4 w-4 shrink-0" />
              <span className="truncate">{currentUser.email}</span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-glass-border pt-4">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handlePasswordReset}
              disabled={securityBusy}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-glass-border bg-background px-3.5 py-2 text-xs font-semibold text-primary transition hover:border-accent disabled:opacity-60"
            >
              <KeyRound className="h-3.5 w-3.5 text-accent" />
              Send Password Reset Email
            </button>
            {!emailVerified && (
              <button
                type="button"
                onClick={handleResendVerification}
                disabled={securityBusy}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-accent/40 bg-accent/10 px-3.5 py-2 text-xs font-semibold text-accent transition hover:bg-accent/20 disabled:opacity-60"
              >
                Resend Verification Email
              </button>
            )}
          </div>

          <button
            type="submit"
            disabled={saving}
            className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-accent px-5 py-2.5 text-sm font-bold text-white transition hover:bg-accent-hover disabled:opacity-60"
          >
            {saving && <LoaderCircle className="h-4 w-4 animate-spin" />}
            Save Profile
          </button>
        </div>
      </form>

      {/* Quick Account Shortcuts */}
      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Link
          href="/orders"
          className="flex items-center gap-3 rounded-xl border border-glass-border bg-card p-4 transition hover:border-accent"
        >
          <ClipboardList className="h-5 w-5 text-accent" />
          <div>
            <p className="text-sm font-semibold text-primary">My Orders</p>
            <p className="text-xs text-secondary">Track &amp; submit UTR</p>
          </div>
        </Link>

        <Link
          href="/wishlist"
          className="flex items-center gap-3 rounded-xl border border-glass-border bg-card p-4 transition hover:border-accent"
        >
          <Heart className="h-5 w-5 text-accent" />
          <div>
            <p className="text-sm font-semibold text-primary">
              Wishlist ({wishlistCount})
            </p>
            <p className="text-xs text-secondary">Saved games</p>
          </div>
        </Link>

        <Link
          href="/checkout"
          className="flex items-center gap-3 rounded-xl border border-glass-border bg-card p-4 transition hover:border-accent"
        >
          <ShoppingBag className="h-5 w-5 text-accent" />
          <div>
            <p className="text-sm font-semibold text-primary">
              Cart ({totalItems})
            </p>
            <p className="text-xs text-secondary">Ready to checkout</p>
          </div>
        </Link>

        <Link
          href="/support"
          className="flex items-center gap-3 rounded-xl border border-glass-border bg-card p-4 transition hover:border-accent"
        >
          <HelpCircle className="h-5 w-5 text-accent" />
          <div>
            <p className="text-sm font-semibold text-primary">Support</p>
            <p className="text-xs text-secondary">FAQs &amp; tickets</p>
          </div>
        </Link>
      </section>
    </main>
  );
}
