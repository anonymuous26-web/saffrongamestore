"use client";

import { useEffect, useMemo, useState } from "react";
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
  Pencil,
  ShieldAlert,
  ShoppingBag,
  User,
} from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useCart } from "@/contexts/CartContext";
import {
  AVATAR_CATEGORIES,
  AVATAR_MANIFEST,
  AVATAR_MAP,
  resolveAvatarSrc,
} from "@/lib/avatars";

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
  const [selectedAvatarId, setSelectedAvatarId] = useState("");
  const [activeCategory, setActiveCategory] = useState("All");
  const [galleryOpen, setGalleryOpen] = useState(true);
  const [saving, setSaving] = useState(false);
  const [securityBusy, setSecurityBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (!currentUser) return;
    setDisplayName(currentUser.displayName || "");
    setSelectedAvatarId(currentUser.avatarId || "");
  }, [currentUser]);

  const filteredAvatars = useMemo(() => {
    if (activeCategory === "All") return AVATAR_MANIFEST;
    return AVATAR_MANIFEST.filter((a) => a.category === activeCategory);
  }, [activeCategory]);

  if (loading) {
    return (
      <main className="mx-auto max-w-5xl px-4 py-12 sm:px-6 lg:px-8">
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
            Choose from 50 gaming avatars, customize your display name, and manage account security.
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

  const previewAvatarSrc =
    (selectedAvatarId && AVATAR_MAP[selectedAvatarId]?.path) ||
    currentUser.photoURL ||
    "";
  const savedAvatarSrc = resolveAvatarSrc(currentUser);
  const selectedMeta = selectedAvatarId ? AVATAR_MAP[selectedAvatarId] : null;

  async function handleSaveProfile(e) {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    setMessage("");
    setError("");
    try {
      await updateUserProfile({
        displayName,
        avatarId: selectedAvatarId,
      });
      setMessage("Profile saved! Your avatar and display name are updated.");
    } catch (err) {
      setError(err?.message || "Could not update profile.");
    } finally {
      setSaving(false);
    }
  }

  function handleCancelAvatar() {
    setSelectedAvatarId(currentUser.avatarId || "");
    setMessage("");
    setError("");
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
    <main className="mx-auto max-w-5xl space-y-8 px-4 py-10 sm:px-6 lg:px-8">
      {/* Header Summary */}
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-glass-border bg-card p-6">
        <div className="flex items-center gap-4">
          {savedAvatarSrc ? (
            <img
              src={savedAvatarSrc}
              alt={currentUser.displayName || "Profile avatar"}
              className="h-16 w-16 rounded-full border-2 border-accent/60 bg-elevated object-cover"
            />
          ) : (
            <div className="flex h-16 w-16 items-center justify-center rounded-full border-2 border-glass-border bg-elevated text-xl font-bold text-accent">
              {(currentUser.displayName || currentUser.email || "P")[0].toUpperCase()}
            </div>
          )}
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

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setGalleryOpen((v) => !v)}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-glass-border bg-elevated px-4 py-2 text-xs font-semibold text-primary transition hover:border-accent"
          >
            <Pencil className="h-3.5 w-3.5 text-accent" />
            {galleryOpen ? "Hide Avatar Gallery" : "Edit Avatar"}
          </button>
          <button
            type="button"
            onClick={() => logout?.()}
            className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-danger/40 bg-danger/10 px-4 py-2 text-xs font-semibold text-danger transition hover:bg-danger/20"
          >
            <LogOut className="h-4 w-4" />
            Sign out
          </button>
        </div>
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

      {/* Profile Form + 50-Avatar Gallery */}
      <form
        onSubmit={handleSaveProfile}
        className="space-y-6 rounded-2xl border border-glass-border bg-card p-6"
      >
        {galleryOpen && (
          <div className="space-y-5 border-b border-glass-border pb-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="text-lg font-bold text-primary">
                  50-Avatar Profile Gallery
                </h2>
                <p className="mt-0.5 text-xs text-secondary">
                  Select an avatar below or keep your default Google/initial photo.
                </p>
              </div>

              {/* Larger Preview */}
              <div className="flex items-center gap-3 rounded-xl border border-glass-border bg-background px-3.5 py-2">
                {previewAvatarSrc ? (
                  <img
                    src={previewAvatarSrc}
                    alt={selectedMeta?.name || "Selected avatar preview"}
                    className="h-12 w-12 rounded-full border border-accent object-cover"
                  />
                ) : (
                  <div className="flex h-12 w-12 items-center justify-center rounded-full border border-glass-border bg-elevated text-sm font-bold text-accent">
                    {(displayName || currentUser.email || "P")[0].toUpperCase()}
                  </div>
                )}
                <div className="text-xs">
                  <p className="font-semibold text-primary">
                    {selectedMeta ? selectedMeta.name : "Default / Google Photo"}
                  </p>
                  <p className="text-secondary">
                    {selectedMeta ? selectedMeta.category : "Fallback avatar"}
                  </p>
                </div>
              </div>
            </div>

            {/* Category Tabs */}
            <div
              role="tablist"
              aria-label="Avatar categories"
              className="flex gap-2 overflow-x-auto pb-1"
            >
              {["All", ...AVATAR_CATEGORIES].map((cat) => {
                const active = activeCategory === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setActiveCategory(cat)}
                    className={`shrink-0 cursor-pointer rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                      active
                        ? "bg-accent text-white"
                        : "border border-glass-border bg-background text-secondary hover:border-accent hover:text-primary"
                    }`}
                  >
                    {cat === "All" ? `All (${AVATAR_MANIFEST.length})` : cat}
                  </button>
                );
              })}
            </div>

            {/* Responsive Avatar Grid */}
            <div className="grid grid-cols-3 gap-3 sm:grid-cols-5 md:grid-cols-6 lg:grid-cols-8">
              {filteredAvatars.map((avatar) => {
                const active = selectedAvatarId === avatar.id;
                return (
                  <button
                    key={avatar.id}
                    type="button"
                    onClick={() => setSelectedAvatarId(avatar.id)}
                    aria-pressed={active}
                    aria-label={`${avatar.name} (${avatar.category})`}
                    className={`group relative flex cursor-pointer flex-col items-center gap-1.5 rounded-xl border p-2.5 text-center transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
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
                      src={avatar.path}
                      alt={avatar.name}
                      loading="lazy"
                      className="h-14 w-14 rounded-full object-cover"
                    />
                    <span className="line-clamp-1 text-[10px] font-medium text-primary">
                      {avatar.name}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setSelectedAvatarId("")}
                className="cursor-pointer text-xs font-medium text-secondary underline hover:text-primary"
              >
                Use default / Google photo instead
              </button>
              <button
                type="button"
                onClick={handleCancelAvatar}
                className="cursor-pointer rounded-lg border border-glass-border px-3 py-1.5 text-xs font-semibold text-secondary hover:border-accent hover:text-primary"
              >
                Cancel selection
              </button>
            </div>
          </div>
        )}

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
