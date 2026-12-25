"use client";

import { useCallback, useEffect, useState } from "react";
import { Save, Plus, Trash2, ArrowUp, ArrowDown } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { apiUrl } from "@/lib/api";

export default function AdminCampaignsPage() {
  const { firebaseUser, getIdToken } = useAuth();
  const [config, setConfig] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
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
    } catch (err) {
      setError(err?.message || "Save failed.");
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
                <input
                  value={slide.imageUrl || ""}
                  onChange={(e) => {
                    const next = [...config.heroSlides];
                    next[idx] = { ...next[idx], imageUrl: e.target.value };
                    setConfig({ ...config, heroSlides: next });
                  }}
                  placeholder="Landscape banner image URL (https://...)"
                  className="rounded-lg border border-glass-border bg-card px-3 py-2 text-sm text-primary sm:col-span-2"
                />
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
