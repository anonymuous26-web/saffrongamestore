"use client";

import { useCallback, useEffect, useState } from "react";
import { Save, Plus, Trash2, ArrowUp, ArrowDown, Sparkles, Upload, Ban } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { apiUrl } from "@/lib/api";
import { uploadAdminImageToCloudinary } from "@/lib/cloudinaryUpload";
import { SEASONAL_FESTIVALS, SEASONAL_MAP } from "@/lib/seasonal";

export default function AdminCampaignsPage() {
  const { firebaseUser, getIdToken } = useAuth();
  const [config, setConfig] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingSlideIdx, setUploadingSlideIdx] = useState(null);
  const [previewViewport, setPreviewViewport] = useState("desktop");
  const [previewIdx, setPreviewIdx] = useState(0);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const loadConfig = useCallback(async () => {
    setLoading(true);
    try {
      const token = getIdToken
        ? await getIdToken()
        : await firebaseUser?.getIdToken();
      if (!token) return;
      const res = await fetch(apiUrl("/api/admin/storefront"), {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (res.ok && data.config) setConfig(data.config);
    } catch {
      setError("Failed to load storefront settings.");
    } finally {
      setLoading(false);
    }
  }, [firebaseUser, getIdToken]);

  useEffect(() => {
    loadConfig();
  }, [loadConfig]);

  async function handleSave(e) {
    e.preventDefault();
    if (!config) return;
    setSaving(true);
    setMessage("");
    setError("");
    try {
      const token = getIdToken
        ? await getIdToken()
        : await firebaseUser?.getIdToken();
      const res = await fetch(apiUrl("/api/admin/storefront"), {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(config),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not save settings.");
      setMessage("Storefront campaigns and layout saved.");
      await loadConfig();
    } catch (err) {
      setError(err?.message || "Save failed.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDisableAllSeasonal() {
    setSaving(true);
    setError("");
    setMessage("");
    try {
      const token = getIdToken
        ? await getIdToken()
        : await firebaseUser?.getIdToken();
      if (!token) throw new Error("Sign in required.");
      const res = await fetch(apiUrl("/api/admin/storefront"), {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ disableAllSeasonal: true }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not disable seasonal effects.");
      setMessage("All seasonal effects have been disabled.");
      await loadConfig();
    } catch (err) {
      setError(err?.message || "Disable failed.");
    } finally {
      setSaving(false);
    }
  }

  function moveSection(index, delta) {
    const next = [...(config.sections || [])];
    const target = index + delta;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]];
    setConfig({ ...config, sections: next });
  }

  if (loading || !config) {
    return (
      <div className="space-y-6" aria-busy="true">
        <div className="h-10 w-64 animate-pulse rounded-lg bg-card" />
        <div className="h-44 animate-pulse rounded-2xl border border-glass-border bg-card" />
        <div className="h-56 animate-pulse rounded-2xl border border-glass-border bg-card" />
      </div>
    );
  }

  return (
    <form onSubmit={handleSave} className="space-y-8">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-primary">
            Campaigns &amp; Storefront CMS
          </h1>
          <p className="mt-1 text-sm text-secondary">
            Manage announcement strip, hero slides (up to 5), homepage section
            order, setup guides, and FAQs.
          </p>
        </div>
        <button
          type="submit"
          disabled={saving}
          className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-accent px-5 py-2.5 text-sm font-bold text-white transition hover:bg-accent-hover disabled:opacity-50"
        >
          <Save className="h-4 w-4" />
          {saving ? "Saving..." : "Save All Changes"}
        </button>
      </header>

      {error && (
        <div className="rounded-xl border border-danger/30 bg-danger/10 p-4 text-sm text-danger">
          {error}
        </div>
      )}
      {message && (
        <div className="rounded-xl border border-success/30 bg-success/10 p-4 text-sm text-success">
          {message}
        </div>
      )}

      {/* Maintenance Window & Platform Coming Soon */}
      <section className="space-y-4 rounded-2xl border border-glass-border bg-card p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-bold text-primary">
              Maintenance Window &amp; Platform Availability
            </h2>
            <p className="text-xs text-secondary">
              Lock the public storefront during maintenance, and control Coming Soon notices for Xbox &amp; Subscriptions.
            </p>
          </div>
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-1.5 text-xs font-semibold text-amber-300">
            <input
              type="checkbox"
              checked={Boolean(config.maintenanceMode?.enabled)}
              onChange={(e) =>
                setConfig({
                  ...config,
                  maintenanceMode: {
                    ...(config.maintenanceMode || {}),
                    enabled: e.target.checked,
                  },
                })
              }
            />
            Maintenance Mode Active
          </label>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <input
            value={config.maintenanceMode?.title || ""}
            onChange={(e) =>
              setConfig({
                ...config,
                maintenanceMode: {
                  ...(config.maintenanceMode || {}),
                  title: e.target.value,
                },
              })
            }
            placeholder="Maintenance heading (e.g. Store Under Maintenance)"
            className="rounded-lg border border-glass-border bg-background px-3 py-2 text-sm text-primary"
          />
          <input
            value={config.maintenanceMode?.message || ""}
            onChange={(e) =>
              setConfig({
                ...config,
                maintenanceMode: {
                  ...(config.maintenanceMode || {}),
                  message: e.target.value,
                },
              })
            }
            placeholder="Message shown to visitors while site is under maintenance"
            className="rounded-lg border border-glass-border bg-background px-3 py-2 text-sm text-primary"
          />
        </div>
      </section>

      {/* Running Offer Display Banner */}
      <section className="space-y-4 rounded-2xl border border-glass-border bg-card p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-bold text-primary">
              Running Offer Display
            </h2>
            <p className="text-xs text-secondary">
              Highlight an active store-wide offer banner on the homepage for
              customers.
            </p>
          </div>
          <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-primary">
            <input
              type="checkbox"
              checked={Boolean(config.offerDisplay?.enabled)}
              onChange={(e) =>
                setConfig({
                  ...config,
                  offerDisplay: {
                    ...(config.offerDisplay || {}),
                    enabled: e.target.checked,
                  },
                })
              }
            />
            Show Offer Display
          </label>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <input
            value={config.offerDisplay?.badge || ""}
            onChange={(e) =>
              setConfig({
                ...config,
                offerDisplay: {
                  ...(config.offerDisplay || {}),
                  badge: e.target.value,
                },
              })
            }
            placeholder="Badge (e.g. LIMITED OFFER)"
            className="rounded-lg border border-glass-border bg-background px-3 py-2 text-sm text-primary focus:border-accent focus:outline-none"
          />
          <input
            value={config.offerDisplay?.discountText || ""}
            onChange={(e) =>
              setConfig({
                ...config,
                offerDisplay: {
                  ...(config.offerDisplay || {}),
                  discountText: e.target.value,
                },
              })
            }
            placeholder="Highlight (e.g. UP TO 30% OFF)"
            className="rounded-lg border border-glass-border bg-background px-3 py-2 text-sm text-primary focus:border-accent focus:outline-none"
          />
          <input
            value={config.offerDisplay?.title || ""}
            onChange={(e) =>
              setConfig({
                ...config,
                offerDisplay: {
                  ...(config.offerDisplay || {}),
                  title: e.target.value,
                },
              })
            }
            placeholder="Offer Title (e.g. Saffron Weekend Sale)"
            className="rounded-lg border border-glass-border bg-background px-3 py-2 text-sm text-primary focus:border-accent focus:outline-none sm:col-span-2"
          />
          <input
            value={config.offerDisplay?.description || ""}
            onChange={(e) =>
              setConfig({
                ...config,
                offerDisplay: {
                  ...(config.offerDisplay || {}),
                  description: e.target.value,
                },
              })
            }
            placeholder="Short offer description"
            className="rounded-lg border border-glass-border bg-background px-3 py-2 text-sm text-primary focus:border-accent focus:outline-none sm:col-span-2"
          />
          <input
            value={config.offerDisplay?.ctaLabel || ""}
            onChange={(e) =>
              setConfig({
                ...config,
                offerDisplay: {
                  ...(config.offerDisplay || {}),
                  ctaLabel: e.target.value,
                },
              })
            }
            placeholder="Button text (e.g. Grab Offer)"
            className="rounded-lg border border-glass-border bg-background px-3 py-2 text-sm text-primary focus:border-accent focus:outline-none"
          />
          <input
            value={config.offerDisplay?.ctaHref || ""}
            onChange={(e) =>
              setConfig({
                ...config,
                offerDisplay: {
                  ...(config.offerDisplay || {}),
                  ctaHref: e.target.value,
                },
              })
            }
            placeholder="Button link (e.g. /explore?discounted=true)"
            className="rounded-lg border border-glass-border bg-background px-3 py-2 text-sm text-primary focus:border-accent focus:outline-none"
          />
        </div>
      </section>

      {/* Festival Effects (Site-Wide) */}
      <section className="space-y-4 rounded-2xl border border-glass-border bg-card p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-2 text-lg font-bold text-primary">
              <Sparkles className="h-5 w-5 text-accent" />
              Festival Effects (Whole Website)
            </h2>
            <p className="text-xs text-secondary">
              Toggle site-wide festival effects (Christmas snowfall, New Year
              fireworks &amp; sprinkles, Holi click balloons, Diwali diyas &amp;
              firecrackers) with an optional gift coupon popup.
            </p>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-secondary">
              Active Festival Theme
            </label>
            <select
              value={config.festivalEffects?.theme || "none"}
              onChange={(e) =>
                setConfig({
                  ...config,
                  festivalEffects: {
                    ...(config.festivalEffects || {}),
                    theme: e.target.value,
                  },
                })
              }
              className="w-full rounded-lg border border-glass-border bg-background px-3 py-2 text-sm text-primary focus:border-accent focus:outline-none"
            >
              <option value="none">Off (Normal Storefront)</option>
              <option value="christmas">Christmas (Dec 24–26 / Snowfall &amp; Frost)</option>
              <option value="new_year">New Year (Dec 31–Jan 2 / Burst &amp; Countdown)</option>
              <option value="diwali">Diwali (Diyas, Rangoli &amp; Golden Sparkles)</option>
              <option value="holi">Holi (Powder Edge Accents &amp; Color Particles)</option>
              <option value="navratri">Navratri (Dandiya Border &amp; Garba Glow)</option>
              <option value="eid">Eid (Crescent, Stars &amp; Lanterns)</option>
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-secondary">
              Effect Intensity
            </label>
            <select
              value={config.festivalEffects?.intensity || "subtle"}
              onChange={(e) =>
                setConfig({
                  ...config,
                  festivalEffects: {
                    ...(config.festivalEffects || {}),
                    intensity: e.target.value,
                  },
                })
              }
              className="w-full rounded-lg border border-glass-border bg-background px-3 py-2 text-sm text-primary focus:border-accent focus:outline-none"
            >
              <option value="subtle">Subtle (Default)</option>
              <option value="standard">Standard</option>
              <option value="static">Static (No Particles)</option>
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-secondary">
              Festival Gift Mode (Select Only One)
            </label>
            <select
              value={config.festivalEffects?.giftMode || "none"}
              onChange={(e) =>
                setConfig({
                  ...config,
                  festivalEffects: {
                    ...(config.festivalEffects || {}),
                    giftMode: e.target.value,
                    giftEnabled: e.target.value !== "none",
                  },
                })
              }
              className="w-full rounded-lg border border-glass-border bg-background px-3 py-2 text-sm text-primary focus:border-accent focus:outline-none"
            >
              <option value="none">Off (No Gift Popup)</option>
              <option value="admin_coupon">Admin Fixed Coupon</option>
              <option value="random_gift">Random Gift per User (Random % &amp; Random Games)</option>
            </select>
          </div>

          {config.festivalEffects?.giftMode === "admin_coupon" && (
            <div className="grid grid-cols-3 gap-2">
              <div className="col-span-2">
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-secondary">
                  Admin Gift Coupon Code
                </label>
                <input
                  value={config.festivalEffects?.giftCouponCode || ""}
                  onChange={(e) =>
                    setConfig({
                      ...config,
                      festivalEffects: {
                        ...(config.festivalEffects || {}),
                        giftCouponCode: e.target.value.toUpperCase(),
                      },
                    })
                  }
                  placeholder="e.g. XMAS20 or DIWALI15"
                  className="w-full rounded-lg border border-glass-border bg-background px-3 py-2 text-sm uppercase text-primary focus:border-accent focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-secondary">
                  New Code %
                </label>
                <input
                  type="number"
                  min={1}
                  max={99}
                  value={config.festivalEffects?.adminCouponDiscountPercent ?? 15}
                  onChange={(e) =>
                    setConfig({
                      ...config,
                      festivalEffects: {
                        ...(config.festivalEffects || {}),
                        adminCouponDiscountPercent: Number(e.target.value) || 15,
                      },
                    })
                  }
                  title="Discount % used if this code is created automatically in Master Coupons"
                  className="w-full rounded-lg border border-glass-border bg-background px-2.5 py-2 text-sm text-primary focus:border-accent focus:outline-none"
                />
              </div>
            </div>
          )}

          {config.festivalEffects?.giftMode === "random_gift" && (
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-secondary">
                  Min %
                </label>
                <input
                  type="number"
                  min={5}
                  max={80}
                  value={config.festivalEffects?.randomMinPercent ?? 10}
                  onChange={(e) =>
                    setConfig({
                      ...config,
                      festivalEffects: {
                        ...(config.festivalEffects || {}),
                        randomMinPercent: Number(e.target.value) || 10,
                      },
                    })
                  }
                  className="w-full rounded-lg border border-glass-border bg-background px-2.5 py-2 text-sm text-primary focus:border-accent focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-secondary">
                  Max %
                </label>
                <input
                  type="number"
                  min={5}
                  max={90}
                  value={config.festivalEffects?.randomMaxPercent ?? 30}
                  onChange={(e) =>
                    setConfig({
                      ...config,
                      festivalEffects: {
                        ...(config.festivalEffects || {}),
                        randomMaxPercent: Number(e.target.value) || 30,
                      },
                    })
                  }
                  className="w-full rounded-lg border border-glass-border bg-background px-2.5 py-2 text-sm text-primary focus:border-accent focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-secondary">
                  Games
                </label>
                <input
                  type="number"
                  min={1}
                  max={5}
                  value={config.festivalEffects?.randomGameCount ?? 3}
                  onChange={(e) =>
                    setConfig({
                      ...config,
                      festivalEffects: {
                        ...(config.festivalEffects || {}),
                        randomGameCount: Number(e.target.value) || 3,
                      },
                    })
                  }
                  className="w-full rounded-lg border border-glass-border bg-background px-2.5 py-2 text-sm text-primary focus:border-accent focus:outline-none"
                />
              </div>
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-secondary">
              Gift Button / Title Label
            </label>
            <input
              value={config.festivalEffects?.giftLabel || ""}
              onChange={(e) =>
                setConfig({
                  ...config,
                  festivalEffects: {
                    ...(config.festivalEffects || {}),
                    giftLabel: e.target.value,
                  },
                })
              }
              placeholder="e.g. Santa's 20% OFF Gift"
              className="w-full rounded-lg border border-glass-border bg-background px-3 py-2 text-sm text-primary focus:border-accent focus:outline-none"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-secondary">
              Custom Festival Greeting (Optional)
            </label>
            <input
              value={config.festivalEffects?.greetingText || ""}
              onChange={(e) =>
                setConfig({
                  ...config,
                  festivalEffects: {
                    ...(config.festivalEffects || {}),
                    greetingText: e.target.value,
                  },
                })
              }
              placeholder="Custom message shown inside the festival gift popup"
              className="w-full rounded-lg border border-glass-border bg-background px-3 py-2 text-sm text-primary focus:border-accent focus:outline-none"
            />
          </div>
        </div>
      </section>

      {/* Scheduled Seasonal Campaigns Engine */}
      <section className="space-y-4 rounded-2xl border border-glass-border bg-card p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-primary">
              Scheduled Seasonal Effects
            </h2>
            <p className="text-xs text-secondary">
              Schedule Christmas, New Year, Diwali, Holi, Navratri, or Eid with
              priority overlap resolution and admin-only preview.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleDisableAllSeasonal}
              disabled={saving}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-danger/40 bg-danger/10 px-3 py-2 text-xs font-semibold text-danger transition hover:bg-danger/20 disabled:opacity-50"
            >
              <Ban className="h-3.5 w-3.5" />
              Disable all seasonal effects
            </button>
            <button
              type="button"
              onClick={() =>
                setConfig({
                  ...config,
                  seasonalCampaigns: [
                    ...(config.seasonalCampaigns || []),
                    {
                      id: `seasonal-${Date.now()}`,
                      festivalType: "christmas",
                      displayName: "Christmas",
                      enabled: true,
                      mode: "preview",
                      useRecurringDates: true,
                      startAt: "",
                      endAt: "",
                      timezone: "Asia/Kolkata",
                      priority: 10,
                      intensity: "subtle",
                      greetingText: "",
                      heroDecoration: true,
                      announcementDecoration: true,
                      homepageParticles: true,
                      showCountdown: false,
                      eidOccasion: "",
                      collectionHref: "",
                      status: "preview",
                    },
                  ],
                })
              }
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-accent px-3 py-2 text-xs font-bold text-white transition hover:bg-accent-hover"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Seasonal Campaign
            </button>
          </div>
        </div>

        {(config.seasonalCampaigns || []).length === 0 ? (
          <p className="rounded-xl border border-glass-border bg-background p-4 text-xs text-secondary">
            No scheduled seasonal campaigns configured. Click &ldquo;Add Seasonal Campaign&rdquo; to schedule a festival or test one in admin-only preview mode.
          </p>
        ) : (
          <div className="space-y-4">
            {(config.seasonalCampaigns || []).map((camp, idx) => {
              const festMeta = SEASONAL_MAP[camp.festivalType] || SEASONAL_FESTIVALS[0];
              const isRecurringCapable =
                camp.festivalType === "christmas" ||
                camp.festivalType === "new_year";
              const statusColors = {
                active: "border-success/40 bg-success/10 text-success",
                scheduled: "border-accent/40 bg-accent/10 text-accent",
                preview: "border-amber-400/40 bg-amber-400/10 text-amber-300",
                expired: "border-glass-border bg-elevated text-secondary",
                disabled: "border-danger/30 bg-danger/10 text-danger",
              };
              const statusLabel = camp.status || (camp.mode === "preview" ? "preview" : camp.enabled ? "scheduled" : "disabled");

              const updateCamp = (patch) => {
                const next = [...(config.seasonalCampaigns || [])];
                next[idx] = { ...next[idx], ...patch };
                setConfig({ ...config, seasonalCampaigns: next });
              };

              return (
                <div
                  key={camp.id || idx}
                  className="space-y-3 rounded-xl border border-glass-border bg-background p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span
                        className="h-2.5 w-2.5 rounded-full"
                        style={{ backgroundColor: festMeta.accent }}
                      />
                      <span className="text-sm font-bold text-primary">
                        {camp.displayName || festMeta.label}
                      </span>
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                          statusColors[statusLabel] || statusColors.disabled
                        }`}
                      >
                        {statusLabel}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setPreviewIdx(idx)}
                        className="rounded-md border border-glass-border px-2.5 py-1 text-xs font-semibold text-primary hover:border-accent"
                      >
                        Preview Card
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const next = (config.seasonalCampaigns || []).filter(
                            (_, i) => i !== idx
                          );
                          setConfig({ ...config, seasonalCampaigns: next });
                        }}
                        aria-label="Remove seasonal campaign"
                        className="rounded-md p-1.5 text-danger hover:bg-danger/10"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-4">
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold uppercase text-secondary">
                        Festival
                      </label>
                      <select
                        value={camp.festivalType}
                        onChange={(e) => {
                          const f = e.target.value;
                          updateCamp({
                            festivalType: f,
                            displayName: SEASONAL_MAP[f]?.label || f,
                            useRecurringDates:
                              f === "christmas" || f === "new_year",
                          });
                        }}
                        className="w-full rounded-lg border border-glass-border bg-card px-2.5 py-2 text-xs text-primary"
                      >
                        {SEASONAL_FESTIVALS.map((f) => (
                          <option key={f.id} value={f.id}>
                            {f.label} ({f.datesHint})
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="mb-1 block text-[11px] font-semibold uppercase text-secondary">
                        Mode
                      </label>
                      <select
                        value={camp.mode || "auto"}
                        onChange={(e) =>
                          updateCamp({
                            mode: e.target.value,
                            enabled: e.target.value !== "off",
                          })
                        }
                        className="w-full rounded-lg border border-glass-border bg-card px-2.5 py-2 text-xs text-primary"
                      >
                        <option value="auto">Auto (Scheduled)</option>
                        <option value="preview">Preview (Admin Only)</option>
                        <option value="off">Off</option>
                      </select>
                    </div>

                    <div>
                      <label className="mb-1 block text-[11px] font-semibold uppercase text-secondary">
                        Intensity
                      </label>
                      <select
                        value={camp.intensity || "subtle"}
                        onChange={(e) =>
                          updateCamp({ intensity: e.target.value })
                        }
                        className="w-full rounded-lg border border-glass-border bg-card px-2.5 py-2 text-xs text-primary"
                      >
                        <option value="subtle">Subtle (Default)</option>
                        <option value="standard">Standard</option>
                        <option value="static">Static</option>
                      </select>
                    </div>

                    <div>
                      <label className="mb-1 block text-[11px] font-semibold uppercase text-secondary">
                        Priority
                      </label>
                      <input
                        type="number"
                        value={camp.priority ?? 10}
                        onChange={(e) =>
                          updateCamp({ priority: Number(e.target.value) || 0 })
                        }
                        className="w-full rounded-lg border border-glass-border bg-card px-2.5 py-2 text-xs text-primary"
                      />
                    </div>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-3">
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold uppercase text-secondary">
                        Start Date &amp; Time ({camp.timezone || "Asia/Kolkata"})
                      </label>
                      <input
                        type="datetime-local"
                        value={(camp.startAt || "").slice(0, 16)}
                        disabled={isRecurringCapable && camp.useRecurringDates}
                        onChange={(e) => updateCamp({ startAt: e.target.value })}
                        className="w-full rounded-lg border border-glass-border bg-card px-2.5 py-2 text-xs text-primary disabled:opacity-50"
                      />
                    </div>

                    <div>
                      <label className="mb-1 block text-[11px] font-semibold uppercase text-secondary">
                        End Date &amp; Time ({camp.timezone || "Asia/Kolkata"})
                      </label>
                      <input
                        type="datetime-local"
                        value={(camp.endAt || "").slice(0, 16)}
                        disabled={isRecurringCapable && camp.useRecurringDates}
                        onChange={(e) => updateCamp({ endAt: e.target.value })}
                        className="w-full rounded-lg border border-glass-border bg-card px-2.5 py-2 text-xs text-primary disabled:opacity-50"
                      />
                    </div>

                    <div>
                      <label className="mb-1 block text-[11px] font-semibold uppercase text-secondary">
                        Greeting Override
                      </label>
                      <input
                        value={camp.greetingText || ""}
                        onChange={(e) =>
                          updateCamp({ greetingText: e.target.value })
                        }
                        placeholder={festMeta.defaultGreeting}
                        className="w-full rounded-lg border border-glass-border bg-card px-2.5 py-2 text-xs text-primary"
                      />
                    </div>
                  </div>

                  {camp.festivalType === "eid" && (
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold uppercase text-secondary">
                        Eid Occasion (Optional)
                      </label>
                      <input
                        value={camp.eidOccasion || ""}
                        onChange={(e) =>
                          updateCamp({ eidOccasion: e.target.value })
                        }
                        placeholder="e.g. Eid al-Fitr or Eid al-Adha"
                        className="w-full rounded-lg border border-glass-border bg-card px-2.5 py-2 text-xs text-primary sm:max-w-xs"
                      />
                    </div>
                  )}

                  <div className="flex flex-wrap gap-4 pt-1 text-xs text-primary">
                    {isRecurringCapable && (
                      <label className="inline-flex cursor-pointer items-center gap-1.5">
                        <input
                          type="checkbox"
                          checked={Boolean(camp.useRecurringDates)}
                          onChange={(e) =>
                            updateCamp({ useRecurringDates: e.target.checked })
                          }
                        />
                        Use recurring annual dates
                      </label>
                    )}
                    <label className="inline-flex cursor-pointer items-center gap-1.5">
                      <input
                        type="checkbox"
                        checked={camp.heroDecoration !== false}
                        onChange={(e) =>
                          updateCamp({ heroDecoration: e.target.checked })
                        }
                      />
                      Hero frame
                    </label>
                    <label className="inline-flex cursor-pointer items-center gap-1.5">
                      <input
                        type="checkbox"
                        checked={camp.announcementDecoration !== false}
                        onChange={(e) =>
                          updateCamp({ announcementDecoration: e.target.checked })
                        }
                      />
                      Announcement motif
                    </label>
                    <label className="inline-flex cursor-pointer items-center gap-1.5">
                      <input
                        type="checkbox"
                        checked={camp.homepageParticles !== false}
                        onChange={(e) =>
                          updateCamp({ homepageParticles: e.target.checked })
                        }
                      />
                      Homepage particles
                    </label>
                    {camp.festivalType === "new_year" && (
                      <label className="inline-flex cursor-pointer items-center gap-1.5">
                        <input
                          type="checkbox"
                          checked={Boolean(camp.showCountdown)}
                          onChange={(e) =>
                            updateCamp({ showCountdown: e.target.checked })
                          }
                        />
                        Midnight countdown
                      </label>
                    )}
                  </div>
                </div>
              );
            })}

            {/* Admin Desktop / Mobile Preview */}
            {(config.seasonalCampaigns || [])[previewIdx] && (
              <div className="rounded-xl border border-glass-border bg-background p-4">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-secondary">
                    Admin Preview —{" "}
                    {SEASONAL_MAP[
                      config.seasonalCampaigns[previewIdx].festivalType
                    ]?.label || "Seasonal"}
                  </span>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => setPreviewViewport("desktop")}
                      className={`rounded-md px-2.5 py-1 text-xs font-semibold ${
                        previewViewport === "desktop"
                          ? "bg-accent text-white"
                          : "border border-glass-border text-secondary"
                      }`}
                    >
                      Desktop
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreviewViewport("mobile")}
                      className={`rounded-md px-2.5 py-1 text-xs font-semibold ${
                        previewViewport === "mobile"
                          ? "bg-accent text-white"
                          : "border border-glass-border text-secondary"
                      }`}
                    >
                      Mobile
                    </button>
                  </div>
                </div>
                <div
                  className={`mx-auto rounded-xl border border-glass-border bg-card p-4 transition-all ${
                    previewViewport === "mobile" ? "max-w-xs" : "w-full"
                  }`}
                  style={{
                    borderColor: `${
                      SEASONAL_MAP[
                        config.seasonalCampaigns[previewIdx].festivalType
                      ]?.accent || "#FF6A00"
                    }55`,
                  }}
                >
                  <p className="text-xs font-semibold text-primary">
                    {config.seasonalCampaigns[previewIdx].greetingText ||
                      SEASONAL_MAP[
                        config.seasonalCampaigns[previewIdx].festivalType
                      ]?.defaultGreeting}
                  </p>
                  <p className="mt-1 text-[11px] text-secondary">
                    Intensity: {config.seasonalCampaigns[previewIdx].intensity} •
                    Mode: {config.seasonalCampaigns[previewIdx].mode}
                  </p>
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Announcement Strip */}
      <section className="space-y-4 rounded-2xl border border-glass-border bg-card p-6">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-primary">
            1. Announcement Strip
          </h2>
          <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-primary">
            <input
              type="checkbox"
              checked={config.announcement?.enabled !== false}
              onChange={(e) =>
                setConfig({
                  ...config,
                  announcement: {
                    ...config.announcement,
                    enabled: e.target.checked,
                  },
                })
              }
            />
            Visible
          </label>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <input
            value={config.announcement?.text || ""}
            onChange={(e) =>
              setConfig({
                ...config,
                announcement: { ...config.announcement, text: e.target.value },
              })
            }
            placeholder="Announcement banner text"
            className="rounded-lg border border-glass-border bg-background px-3 py-2 text-sm text-primary focus:border-accent focus:outline-none sm:col-span-2"
          />
          <input
            value={config.announcement?.couponCode || ""}
            onChange={(e) =>
              setConfig({
                ...config,
                announcement: {
                  ...config.announcement,
                  couponCode: e.target.value.toUpperCase(),
                },
              })
            }
            placeholder="Optional copyable coupon code"
            className="rounded-lg border border-glass-border bg-background px-3 py-2 text-sm uppercase text-primary focus:border-accent focus:outline-none"
          />
          <div className="grid grid-cols-2 gap-2">
            <input
              type="date"
              value={config.announcement?.startsAt || ""}
              onChange={(e) =>
                setConfig({
                  ...config,
                  announcement: {
                    ...config.announcement,
                    startsAt: e.target.value,
                  },
                })
              }
              title="Start date"
              className="rounded-lg border border-glass-border bg-background px-3 py-2 text-xs text-primary focus:border-accent focus:outline-none"
            />
            <input
              type="date"
              value={config.announcement?.endsAt || ""}
              onChange={(e) =>
                setConfig({
                  ...config,
                  announcement: {
                    ...config.announcement,
                    endsAt: e.target.value,
                  },
                })
              }
              title="End date"
              className="rounded-lg border border-glass-border bg-background px-3 py-2 text-xs text-primary focus:border-accent focus:outline-none"
            />
          </div>
        </div>
      </section>

      {/* Hero Slides (up to 5) */}
      <section className="space-y-4 rounded-2xl border border-glass-border bg-card p-6">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-primary">
            2. Hero Campaign Slides ({(config.heroSlides || []).length}/5)
          </h2>
          {(config.heroSlides || []).length < 5 && (
            <button
              type="button"
              onClick={() =>
                setConfig({
                  ...config,
                  heroSlides: [
                    ...(config.heroSlides || []),
                    {
                      id: `slide-${Date.now()}`,
                      title: "",
                      subtitle: "",
                      platform: "PC",
                      ctaLabel: "Explore Deal",
                      ctaHref: "/explore",
                      imageUrl: "",
                    },
                  ],
                })
              }
              className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-glass-border bg-background px-3 py-1.5 text-xs font-semibold text-accent hover:border-accent"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Slide
            </button>
          )}
        </div>

        <div className="space-y-4">
          {(config.heroSlides || []).map((slide, idx) => (
            <div
              key={slide.id || idx}
              className="space-y-3 rounded-xl border border-glass-border bg-background p-4"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-accent">
                  Slide {idx + 1}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setConfig({
                      ...config,
                      heroSlides: config.heroSlides.filter((_, i) => i !== idx),
                    })
                  }
                  className="cursor-pointer text-danger hover:opacity-80"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <input
                  value={slide.title || ""}
                  onChange={(e) => {
                    const next = [...config.heroSlides];
                    next[idx] = { ...next[idx], title: e.target.value };
                    setConfig({ ...config, heroSlides: next });
                  }}
                  placeholder="Campaign title"
                  className="rounded-lg border border-glass-border bg-card px-3 py-2 text-sm text-primary"
                />
                <input
                  value={slide.platform || ""}
                  onChange={(e) => {
                    const next = [...config.heroSlides];
                    next[idx] = { ...next[idx], platform: e.target.value };
                    setConfig({ ...config, heroSlides: next });
                  }}
                  placeholder="Platform badge (e.g. PC, PlayStation)"
                  className="rounded-lg border border-glass-border bg-card px-3 py-2 text-sm text-primary"
                />
                <input
                  value={slide.subtitle || ""}
                  onChange={(e) => {
                    const next = [...config.heroSlides];
                    next[idx] = { ...next[idx], subtitle: e.target.value };
                    setConfig({ ...config, heroSlides: next });
                  }}
                  placeholder="Short description"
                  className="rounded-lg border border-glass-border bg-card px-3 py-2 text-sm text-primary sm:col-span-2"
                />
                <div className="sm:col-span-2 rounded-lg border border-glass-border bg-card p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-medium text-secondary">
                      Landscape Banner Image (Cloudinary)
                    </span>
                    <div className="flex items-center gap-2">
                      {slide.imageUrl && (
                        <button
                          type="button"
                          onClick={() => {
                            const next = [...config.heroSlides];
                            next[idx] = { ...next[idx], imageUrl: "" };
                            setConfig({ ...config, heroSlides: next });
                          }}
                          className="cursor-pointer rounded border border-red-500/40 px-2 py-1 text-xs text-red-400 hover:bg-red-500/10"
                        >
                          Remove
                        </button>
                      )}
                      <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-accent px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-accent-hover">
                        <Upload className="h-3.5 w-3.5" />
                        {uploadingSlideIdx === idx
                          ? "Uploading..."
                          : slide.imageUrl
                            ? "Replace Banner"
                            : "Upload Banner"}
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          disabled={uploadingSlideIdx === idx}
                          onChange={async (e) => {
                            const file = e.target.files?.[0];
                            e.target.value = "";
                            if (!file) return;
                            setUploadingSlideIdx(idx);
                            setError("");
                            setMessage("");
                            try {
                              const secureUrl =
                                await uploadAdminImageToCloudinary(
                                  file,
                                  firebaseUser
                                );
                              const next = [...config.heroSlides];
                              next[idx] = {
                                ...next[idx],
                                imageUrl: secureUrl,
                              };
                              setConfig({ ...config, heroSlides: next });
                              setMessage("Banner uploaded to Cloudinary.");
                            } catch (err) {
                              setError(
                                err?.message || "Cloudinary upload failed."
                              );
                            } finally {
                              setUploadingSlideIdx(null);
                            }
                          }}
                          className="hidden"
                        />
                      </label>
                    </div>
                  </div>
                  {slide.imageUrl ? (
                    <img
                      src={slide.imageUrl}
                      alt={slide.title || `Hero slide ${idx + 1}`}
                      className="mt-2 h-28 w-full rounded-md object-cover border border-glass-border"
                    />
                  ) : (
                    <p className="mt-2 text-xs text-secondary">
                      No banner uploaded yet. Upload a JPG, PNG, or WebP image (max 5 MB).
                    </p>
                  )}
                </div>
                <input
                  value={slide.ctaLabel || ""}
                  onChange={(e) => {
                    const next = [...config.heroSlides];
                    next[idx] = { ...next[idx], ctaLabel: e.target.value };
                    setConfig({ ...config, heroSlides: next });
                  }}
                  placeholder="CTA label"
                  className="rounded-lg border border-glass-border bg-card px-3 py-2 text-sm text-primary"
                />
                <input
                  value={slide.ctaHref || ""}
                  onChange={(e) => {
                    const next = [...config.heroSlides];
                    next[idx] = { ...next[idx], ctaHref: e.target.value };
                    setConfig({ ...config, heroSlides: next });
                  }}
                  placeholder="CTA link (e.g. /explore?platform=PC)"
                  className="rounded-lg border border-glass-border bg-card px-3 py-2 text-sm text-primary"
                />
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Section Order & Visibility */}
      <section className="space-y-4 rounded-2xl border border-glass-border bg-card p-6">
        <h2 className="text-lg font-bold text-primary">
          3. Homepage Section Order &amp; Headings
        </h2>
        <div className="space-y-2">
          {(config.sections || []).map((sec, idx) => (
            <div
              key={sec.key}
              className="flex flex-wrap items-center gap-3 rounded-xl border border-glass-border bg-background p-3"
            >
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => moveSection(idx, -1)}
                  className="cursor-pointer rounded border border-glass-border p-1 text-secondary hover:text-primary"
                >
                  <ArrowUp className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => moveSection(idx, 1)}
                  className="cursor-pointer rounded border border-glass-border p-1 text-secondary hover:text-primary"
                >
                  <ArrowDown className="h-3.5 w-3.5" />
                </button>
              </div>
              <span className="w-36 text-xs font-bold uppercase text-accent">
                {sec.key}
              </span>
              <input
                value={sec.heading || ""}
                onChange={(e) => {
                  const next = [...config.sections];
                  next[idx] = { ...next[idx], heading: e.target.value };
                  setConfig({ ...config, sections: next });
                }}
                placeholder="Section heading"
                className="min-w-0 flex-1 rounded-lg border border-glass-border bg-card px-3 py-1.5 text-sm text-primary"
              />
              <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-primary">
                <input
                  type="checkbox"
                  checked={sec.visible !== false}
                  onChange={(e) => {
                    const next = [...config.sections];
                    next[idx] = { ...next[idx], visible: e.target.checked };
                    setConfig({ ...config, sections: next });
                  }}
                />
                Visible
              </label>
            </div>
          ))}
        </div>
      </section>

      {/* FAQs */}
      <section className="space-y-4 rounded-2xl border border-glass-border bg-card p-6">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-primary">4. Support FAQs</h2>
          <button
            type="button"
            onClick={() =>
              setConfig({
                ...config,
                faqs: [
                  ...(config.faqs || []),
                  {
                    id: `faq-${Date.now()}`,
                    category: "General",
                    question: "",
                    answer: "",
                  },
                ],
              })
            }
            className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-glass-border bg-background px-3 py-1.5 text-xs font-semibold text-accent hover:border-accent"
          >
            <Plus className="h-3.5 w-3.5" />
            Add FAQ
          </button>
        </div>

        <div className="space-y-3">
          {(config.faqs || []).map((faq, idx) => (
            <div
              key={faq.id || idx}
              className="space-y-2 rounded-xl border border-glass-border bg-background p-4"
            >
              <div className="flex gap-2">
                <input
                  value={faq.question || ""}
                  onChange={(e) => {
                    const next = [...config.faqs];
                    next[idx] = { ...next[idx], question: e.target.value };
                    setConfig({ ...config, faqs: next });
                  }}
                  placeholder="Question"
                  className="flex-1 rounded-lg border border-glass-border bg-card px-3 py-1.5 text-sm text-primary"
                />
                <input
                  value={faq.category || ""}
                  onChange={(e) => {
                    const next = [...config.faqs];
                    next[idx] = { ...next[idx], category: e.target.value };
                    setConfig({ ...config, faqs: next });
                  }}
                  placeholder="Category"
                  className="w-32 rounded-lg border border-glass-border bg-card px-3 py-1.5 text-sm text-primary"
                />
                <button
                  type="button"
                  onClick={() =>
                    setConfig({
                      ...config,
                      faqs: config.faqs.filter((_, i) => i !== idx),
                    })
                  }
                  className="cursor-pointer text-danger"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
              <textarea
                rows={2}
                value={faq.answer || ""}
                onChange={(e) => {
                  const next = [...config.faqs];
                  next[idx] = { ...next[idx], answer: e.target.value };
                  setConfig({ ...config, faqs: next });
                }}
                placeholder="Answer"
                className="w-full rounded-lg border border-glass-border bg-card p-2.5 text-sm text-primary"
              />
            </div>
          ))}
        </div>
      </section>
    </form>
  );
}
