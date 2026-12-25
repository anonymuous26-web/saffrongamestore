"use client";

import { useCallback, useEffect, useState } from "react";
import { collection, getDocs } from "firebase/firestore";
import { Package, Plus, Trash2 } from "lucide-react";
import { db } from "@/firebase";
import { useAuth } from "@/contexts/AuthContext";
import { apiUrl } from "@/lib/api";

export default function AdminBundlesPage() {
  const { firebaseUser, getIdToken } = useAuth();
  const [bundles, setBundles] = useState([]);
  const [games, setGames] = useState([]);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [bundlePrice, setBundlePrice] = useState("");
  const [selectedIds, setSelectedIds] = useState([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const token = getIdToken
        ? await getIdToken()
        : await firebaseUser?.getIdToken();
      if (!token) return;
      const [bRes, gSnap] = await Promise.all([
        fetch(apiUrl("/api/admin/bundles"), {
          headers: { Authorization: `Bearer ${token}` },
        }).then((r) => r.json()),
        getDocs(collection(db, "games")),
      ]);
      setBundles(bRes.bundles || []);
      setGames(gSnap.docs.map((d) => ({ id: d.id, ...d.data() })));
    } catch {}
  }, [firebaseUser, getIdToken]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  function toggleGame(id) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  }

  async function handleCreate(e) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      const token = getIdToken
        ? await getIdToken()
        : await firebaseUser?.getIdToken();
      const res = await fetch(apiUrl("/api/admin/bundles"), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          title,
          description,
          bundlePrice: Number(bundlePrice),
          gameIds: selectedIds,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not create bundle.");
      setTitle("");
      setDescription("");
      setBundlePrice("");
      setSelectedIds([]);
      loadData();
    } catch (err) {
      setError(err?.message || "Failed to create bundle.");
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete(id) {
    const token = getIdToken
      ? await getIdToken()
      : await firebaseUser?.getIdToken();
    await fetch(apiUrl(`/api/admin/bundles/${encodeURIComponent(id)}`), {
      method: "DELETE",
      headers: { Authorization: `Bearer ${token}` },
    });
    loadData();
  }

  return (
    <div className="space-y-8">
      <header>
        <h1 className="text-2xl font-bold text-primary">Bundle Manager</h1>
        <p className="mt-1 text-sm text-secondary">
          Combine 2 or more games into a discounted bundle with live stock
          checks.
        </p>
      </header>

      {error && (
        <div className="rounded-xl border border-danger/30 bg-danger/10 p-4 text-sm text-danger">
          {error}
        </div>
      )}

      <form
        onSubmit={handleCreate}
        className="space-y-4 rounded-2xl border border-glass-border bg-card p-6"
      >
        <h2 className="flex items-center gap-2 text-base font-bold text-primary">
          <Plus className="h-4 w-4 text-accent" />
          Create Bundle
        </h2>

        <div className="grid gap-4 sm:grid-cols-2">
          <input
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Bundle title (e.g. Action Weekend Pack)"
            className="rounded-lg border border-glass-border bg-background px-3 py-2 text-sm text-primary focus:border-accent focus:outline-none"
          />
          <input
            required
            type="number"
            min={1}
            value={bundlePrice}
            onChange={(e) => setBundlePrice(e.target.value)}
            placeholder="Bundle price (₹)"
            className="rounded-lg border border-glass-border bg-background px-3 py-2 text-sm text-primary focus:border-accent focus:outline-none"
          />
        </div>

        <input
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Short description (optional)"
          className="w-full rounded-lg border border-glass-border bg-background px-3 py-2 text-sm text-primary focus:border-accent focus:outline-none"
        />

        <div>
          <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-secondary">
            Select Included Games ({selectedIds.length} selected)
          </p>
          <div className="grid max-h-56 gap-2 overflow-y-auto rounded-xl border border-glass-border bg-background p-3 sm:grid-cols-2 lg:grid-cols-3">
            {games.map((g) => {
              const checked = selectedIds.includes(g.id);
              return (
                <label
                  key={g.id}
                  className={`flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-xs ${
                    checked
                      ? "border-accent bg-accent/10 text-primary"
                      : "border-glass-border bg-card text-secondary"
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleGame(g.id)}
                  />
                  <span className="truncate font-medium">{g.title}</span>
                  <span className="ml-auto shrink-0 font-bold text-primary">
                    ₹{g.price}
                  </span>
                </label>
              );
            })}
          </div>
        </div>

        <button
          type="submit"
          disabled={busy || selectedIds.length < 2}
          className="cursor-pointer rounded-lg bg-accent px-5 py-2.5 text-sm font-bold text-white transition hover:bg-accent-hover disabled:opacity-50"
        >
          {busy ? "Saving..." : "Create Bundle"}
        </button>
      </form>

      <div className="space-y-3">
        {bundles.map((b) => (
          <div
            key={b.id}
            className="flex items-center justify-between gap-4 rounded-xl border border-glass-border bg-card p-4"
          >
            <div>
              <p className="flex items-center gap-2 font-bold text-primary">
                <Package className="h-4 w-4 text-accent" />
                {b.title}
              </p>
              <p className="mt-1 text-xs text-secondary">
                Bundle Price: ₹{b.bundlePrice} •{" "}
                {(b.gameIds || []).length} games
              </p>
            </div>
            <button
              type="button"
              onClick={() => handleDelete(b.id)}
              className="cursor-pointer rounded-lg border border-danger/30 bg-danger/10 p-2 text-danger hover:bg-danger/20"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
