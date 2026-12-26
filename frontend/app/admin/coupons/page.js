"use client";

import { useCallback, useEffect, useState } from "react";
import {
  TicketPercent,
  Plus,
  Trash2,
  Copy,
  Check,
  RefreshCw,
} from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { apiUrl } from "@/lib/api";

export default function AdminCouponsPage() {
  const { firebaseUser, getIdToken } = useAuth();
  const [coupons, setCoupons] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [copiedCode, setCopiedCode] = useState("");

  // Form state
  const [code, setCode] = useState("");
  const [discountType, setDiscountType] = useState("percent");
  const [discountPercent, setDiscountPercent] = useState("15");
  const [discountAmount, setDiscountAmount] = useState("100");
  const [minOrderAmount, setMinOrderAmount] = useState("0");
  const [maxDiscountAmount, setMaxDiscountAmount] = useState("0");
  const [maxUsesTotal, setMaxUsesTotal] = useState("0");
  const [maxUsesPerUser, setMaxUsesPerUser] = useState("1");
  const [applicablePlatforms, setApplicablePlatforms] = useState("");
  const [lifetime, setLifetime] = useState(true);
  const [startsAt, setStartsAt] = useState("");
  const [expiresAt, setExpiresAt] = useState("");
  const [isMaster, setIsMaster] = useState(false);

  const loadCoupons = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const token = getIdToken
        ? await getIdToken()
        : await firebaseUser?.getIdToken();
      if (!token) return;
      const res = await fetch(apiUrl("/api/admin/coupons"), {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not load coupons.");
      setCoupons(data.coupons || []);
    } catch (err) {
      setError(err?.message || "Failed to load coupons.");
    } finally {
      setLoading(false);
    }
  }, [firebaseUser, getIdToken]);

  useEffect(() => {
    loadCoupons();
  }, [loadCoupons]);

  async function handleCreate(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const token = getIdToken
        ? await getIdToken()
        : await firebaseUser?.getIdToken();
      const res = await fetch(apiUrl("/api/admin/coupons"), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          code: code.trim().toUpperCase(),
          discountType,
          discountPercent: Number(discountPercent),
          discountAmount: Number(discountAmount),
          minOrderAmount: Number(minOrderAmount) || 0,
          maxDiscountAmount: Number(maxDiscountAmount) || 0,
          maxUsesTotal: Number(maxUsesTotal) || 0,
          maxUsesPerUser: Number(maxUsesPerUser) || 0,
          applicablePlatforms: applicablePlatforms
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean),
          lifetime,
          startsAt: startsAt || null,
          expiresAt: lifetime ? null : expiresAt,
          isMaster,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not create coupon.");
      setCode("");
      await loadCoupons();
    } catch (err) {
      setError(err?.message || "Could not create coupon.");
    } finally {
      setBusy(false);
    }
  }

  async function handleToggleActive(coupon) {
    const previous = coupons;
    setCoupons((prev) =>
      prev.map((item) =>
        item.code === coupon.code
          ? { ...item, isActive: !coupon.isActive }
          : item
      )
    );
    try {
      const token = getIdToken
        ? await getIdToken()
        : await firebaseUser?.getIdToken();
      const res = await fetch(
        apiUrl(`/api/admin/coupons/${encodeURIComponent(coupon.code)}`),
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ isActive: !coupon.isActive }),
        }
      );
      if (!res.ok) throw new Error("Update failed");
    } catch {
      setCoupons(previous);
    }
  }

  async function handleDelete(couponCode) {
    try {
      const token = getIdToken
        ? await getIdToken()
        : await firebaseUser?.getIdToken();
      await fetch(
        apiUrl(`/api/admin/coupons/${encodeURIComponent(couponCode)}`),
        {
          method: "DELETE",
          headers: { Authorization: `Bearer ${token}` },
        }
      );
      loadCoupons();
    } catch {}
  }

  return (
    <div className="space-y-8">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-primary">
            Master Coupon Manager
          </h1>
          <p className="mt-1 text-sm text-secondary">
            Create percentage or flat INR coupons with spend thresholds, caps,
            and usage limits.
          </p>
        </div>
        <button
          type="button"
          onClick={loadCoupons}
          className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-glass-border bg-card px-4 py-2 text-xs font-semibold text-primary hover:border-accent"
        >
          <RefreshCw className="h-4 w-4" />
          Refresh
        </button>
      </header>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-danger/30 bg-danger/10 p-4 text-sm text-danger"
        >
          {error}
        </div>
      )}

      {/* Create Coupon Form */}
      <form
        onSubmit={handleCreate}
        className="rounded-2xl border border-glass-border bg-card p-6"
      >
        <h2 className="mb-4 flex items-center gap-2 text-base font-bold text-primary">
          <Plus className="h-4 w-4 text-accent" />
          Create New Coupon
        </h2>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="mb-1 block text-xs font-semibold text-secondary">
              Code
            </label>
            <input
              required
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder="SAFFRON20"
              className="w-full rounded-lg border border-glass-border bg-background px-3 py-2 text-sm uppercase text-primary focus:border-accent focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-secondary">
              Discount Type
            </label>
            <select
              value={discountType}
              onChange={(e) => setDiscountType(e.target.value)}
              className="w-full rounded-lg border border-glass-border bg-background px-3 py-2 text-sm text-primary focus:border-accent focus:outline-none"
            >
              <option value="percent">Percentage (%)</option>
              <option value="flat">Flat Amount (₹)</option>
            </select>
          </div>

          {discountType === "percent" ? (
            <div>
              <label className="mb-1 block text-xs font-semibold text-secondary">
                Percent (1–99)
              </label>
              <input
                type="number"
                min={1}
                max={99}
                value={discountPercent}
                onChange={(e) => setDiscountPercent(e.target.value)}
                className="w-full rounded-lg border border-glass-border bg-background px-3 py-2 text-sm text-primary focus:border-accent focus:outline-none"
              />
            </div>
          ) : (
            <div>
              <label className="mb-1 block text-xs font-semibold text-secondary">
                Flat Discount (₹)
              </label>
              <input
                type="number"
                min={1}
                value={discountAmount}
                onChange={(e) => setDiscountAmount(e.target.value)}
                className="w-full rounded-lg border border-glass-border bg-background px-3 py-2 text-sm text-primary focus:border-accent focus:outline-none"
              />
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-semibold text-secondary">
              Max Discount Cap (₹, 0 = none)
            </label>
            <input
              type="number"
              min={0}
              value={maxDiscountAmount}
              onChange={(e) => setMaxDiscountAmount(e.target.value)}
              className="w-full rounded-lg border border-glass-border bg-background px-3 py-2 text-sm text-primary focus:border-accent focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-secondary">
              Min Order Spend (₹)
            </label>
            <input
              type="number"
              min={0}
              value={minOrderAmount}
              onChange={(e) => setMinOrderAmount(e.target.value)}
              className="w-full rounded-lg border border-glass-border bg-background px-3 py-2 text-sm text-primary focus:border-accent focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-secondary">
              Global Limit (0 = unlimited)
            </label>
            <input
              type="number"
              min={0}
              value={maxUsesTotal}
              onChange={(e) => setMaxUsesTotal(e.target.value)}
              className="w-full rounded-lg border border-glass-border bg-background px-3 py-2 text-sm text-primary focus:border-accent focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-secondary">
              Per-User Limit (0 = unlimited)
            </label>
            <input
              type="number"
              min={0}
              value={maxUsesPerUser}
              onChange={(e) => setMaxUsesPerUser(e.target.value)}
              className="w-full rounded-lg border border-glass-border bg-background px-3 py-2 text-sm text-primary focus:border-accent focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-secondary">
              Platforms (comma-separated, blank = all)
            </label>
            <input
              value={applicablePlatforms}
              onChange={(e) => setApplicablePlatforms(e.target.value)}
              placeholder="PC, PlayStation"
              className="w-full rounded-lg border border-glass-border bg-background px-3 py-2 text-sm text-primary focus:border-accent focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-secondary">
              Start Date (optional)
            </label>
            <input
              type="date"
              value={startsAt}
              onChange={(e) => setStartsAt(e.target.value)}
              className="w-full rounded-lg border border-glass-border bg-background px-3 py-2 text-sm text-primary focus:border-accent focus:outline-none"
            />
          </div>

          {!lifetime && (
            <div>
              <label className="mb-1 block text-xs font-semibold text-secondary">
                Expires On
              </label>
              <input
                required
                type="date"
                value={expiresAt}
                onChange={(e) => setExpiresAt(e.target.value)}
                className="w-full rounded-lg border border-glass-border bg-background px-3 py-2 text-sm text-primary focus:border-accent focus:outline-none"
              />
            </div>
          )}

          <div className="flex items-center gap-4 pt-5 sm:col-span-2">
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-primary">
              <input
                type="checkbox"
                checked={lifetime}
                onChange={(e) => setLifetime(e.target.checked)}
              />
              Lifetime
            </label>
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-primary">
              <input
                type="checkbox"
                checked={isMaster}
                onChange={(e) => setIsMaster(e.target.checked)}
              />
              Master Coupon
            </label>
          </div>
        </div>

        <button
          type="submit"
          disabled={busy}
          className="mt-5 cursor-pointer rounded-lg bg-accent px-5 py-2.5 text-sm font-bold text-white transition hover:bg-accent-hover disabled:opacity-50"
        >
          {busy ? "Creating..." : "Create Coupon"}
        </button>
      </form>

      {/* Coupons List */}
      <div className="overflow-hidden rounded-2xl border border-glass-border bg-card">
        <div className="border-b border-glass-border px-5 py-4">
          <h2 className="flex items-center gap-2 text-base font-bold text-primary">
            <TicketPercent className="h-4 w-4 text-accent" />
            Configured Coupons ({coupons.length})
          </h2>
        </div>

        {loading ? (
          <div className="space-y-3 p-4" aria-busy="true">
            {[1, 2, 3].map((n) => (
              <div key={n} className="h-16 animate-pulse rounded-xl bg-background" />
            ))}
          </div>
        ) : coupons.length === 0 ? (
          <div className="p-10 text-center">
            <TicketPercent className="mx-auto mb-2 h-8 w-8 text-accent/60" />
            <p className="text-sm font-semibold text-primary">No coupons configured yet</p>
            <p className="mt-1 text-xs text-secondary">
              Use the form above to create your first percentage or flat INR coupon.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-glass-border">
            {coupons.map((c) => (
              <div
                key={c.code}
                className="flex flex-col justify-between gap-4 p-4 sm:flex-row sm:items-center"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-sm font-bold text-accent">
                      {c.code}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(c.code);
                        setCopiedCode(c.code);
                        setTimeout(() => setCopiedCode(""), 1500);
                      }}
                      className="inline-flex cursor-pointer items-center gap-1 rounded border border-glass-border px-1.5 py-0.5 text-[11px] text-secondary hover:text-primary"
                    >
                      {copiedCode === c.code ? (
                        <Check className="h-3 w-3 text-success" />
                      ) : (
                        <Copy className="h-3 w-3" />
                      )}
                    </button>
                    {c.isMaster && (
                      <span className="rounded bg-accent/15 px-2 py-0.5 text-[10px] font-bold text-accent">
                        MASTER
                      </span>
                    )}
                    {c.source === "festival_random_gift" && (
                      <span className="rounded bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-400">
                        FESTIVAL RANDOM{c.festivalTheme ? ` (${c.festivalTheme.toUpperCase()})` : ""}
                      </span>
                    )}
                    {c.source === "festival_admin" && (
                      <span className="rounded bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-400">
                        FESTIVAL ADMIN{c.festivalTheme ? ` (${c.festivalTheme.toUpperCase()})` : ""}
                      </span>
                    )}
                    <span
                      className={`rounded px-2 py-0.5 text-[10px] font-bold ${
                        c.isActive
                          ? "bg-success/15 text-success"
                          : "bg-danger/15 text-danger"
                      }`}
                    >
                      {c.isActive ? "ACTIVE" : "PAUSED"}
                    </span>
                  </div>
                  <p className="text-xs text-secondary">
                    {c.discountType === "flat"
                      ? `₹${c.discountAmount} flat off`
                      : `${c.discountPercent}% off`}
                    {c.maxDiscountAmount > 0
                      ? ` (cap ₹${c.maxDiscountAmount})`
                      : ""}
                    {c.minOrderAmount > 0
                      ? ` • Min ₹${c.minOrderAmount}`
                      : ""}
                    {" • "}
                    Used {c.usedCount || 0}
                    {c.maxUsesTotal > 0 ? ` / ${c.maxUsesTotal}` : ""}
                    {" • "}
                    {c.lifetime ? "Lifetime" : `Expires ${c.expiresAt}`}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleToggleActive(c)}
                    className="cursor-pointer rounded-lg border border-glass-border bg-background px-3 py-1.5 text-xs font-semibold text-primary hover:border-accent"
                  >
                    {c.isActive ? "Pause" : "Enable"}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(c.code)}
                    aria-label={`Delete ${c.code}`}
                    className="cursor-pointer rounded-lg border border-danger/30 bg-danger/10 p-1.5 text-danger hover:bg-danger/20"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
