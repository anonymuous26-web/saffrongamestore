"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Boxes,
  Download,
  RefreshCw,
  Search,
  AlertTriangle,
  PackageX,
  CheckCircle2,
  Clock3,
  History,
  Plus,
  Minus,
} from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { apiUrl } from "@/lib/api";

const STATUS_BADGES = {
  healthy: "border-emerald-500/30 bg-emerald-500/10 text-emerald-300",
  low: "border-amber-500/40 bg-amber-500/15 text-amber-300",
  out: "border-red-500/40 bg-red-500/15 text-red-300",
};

const STATUS_LABELS = {
  healthy: "In Stock",
  low: "Low Stock",
  out: "Out of Stock",
};

export default function AdminInventoryPage() {
  const { firebaseUser, getIdToken } = useAuth();

  const [tab, setTab] = useState("skus"); // "skus" | "ledger"
  const [skus, setSkus] = useState([]);
  const [summary, setSummary] = useState(null);
  const [ledger, setLedger] = useState([]);
  const [loading, setLoading] = useState(true);
  const [ledgerLoading, setLedgerLoading] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const [search, setSearch] = useState("");
  const [platform, setPlatform] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");

  const [selectedKeys, setSelectedKeys] = useState(new Set());
  const [busyKey, setBusyKey] = useState("");
  const [customDrafts, setCustomDrafts] = useState({});
  const [bulkAmount, setBulkAmount] = useState("10");
  const [bulkMode, setBulkMode] = useState("add");
  const [bulkReason, setBulkReason] = useState("Scheduled restock");
  const [bulkBusy, setBulkBusy] = useState(false);
  const [exportBusy, setExportBusy] = useState(false);

  const authHeaders = useCallback(async () => {
    const token = getIdToken
      ? await getIdToken()
      : await firebaseUser?.getIdToken();
    if (!token) throw new Error("Sign in required.");
    return { Authorization: `Bearer ${token}` };
  }, [firebaseUser, getIdToken]);

  const loadInventory = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const headers = await authHeaders();
      const params = new URLSearchParams();
      if (platform !== "all") params.set("platform", platform);
      if (statusFilter !== "all") params.set("status", statusFilter);
      if (search.trim()) params.set("q", search.trim());

      const res = await fetch(
        apiUrl(`/api/admin/inventory?${params.toString()}`),
        { headers, cache: "no-store" }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Unable to load inventory.");
      setSkus(Array.isArray(data.skus) ? data.skus : []);
      setSummary(data.summary || null);
    } catch (err) {
      setError(err?.message || "Failed to load inventory.");
    } finally {
      setLoading(false);
    }
  }, [authHeaders, platform, statusFilter, search]);

  const loadLedger = useCallback(async () => {
    setLedgerLoading(true);
    try {
      const headers = await authHeaders();
      const res = await fetch(apiUrl("/api/admin/inventory/ledger"), {
        headers,
        cache: "no-store",
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && Array.isArray(data.entries)) {
        setLedger(data.entries);
      }
    } catch {
      // Ignore transient ledger errors
    } finally {
      setLedgerLoading(false);
    }
  }, [authHeaders]);

  useEffect(() => {
    if (!firebaseUser) return;
    const t = setTimeout(() => {
      loadInventory();
    }, 200);
    return () => clearTimeout(t);
  }, [firebaseUser, loadInventory]);

  useEffect(() => {
    if (tab === "ledger" && firebaseUser) {
      loadLedger();
    }
  }, [tab, firebaseUser, loadLedger]);

  const allVisibleSelected = useMemo(
    () =>
      skus.length > 0 && skus.every((row) => selectedKeys.has(row.skuKey)),
    [skus, selectedKeys]
  );

  function toggleSelectAll() {
    if (allVisibleSelected) {
      setSelectedKeys(new Set());
    } else {
      setSelectedKeys(new Set(skus.map((r) => r.skuKey)));
    }
  }

  function toggleOne(skuKey) {
    setSelectedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(skuKey)) next.delete(skuKey);
      else next.add(skuKey);
      return next;
    });
  }

  async function handleAdjust(row, { delta, setStock, reason = "Quick adjust" }) {
    if (busyKey) return;
    setBusyKey(row.skuKey);
    setError("");
    setMessage("");
    try {
      const headers = await authHeaders();
      const res = await fetch(apiUrl("/api/admin/inventory/adjust"), {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          ...headers,
        },
        body: JSON.stringify({
          gameId: row.gameId,
          variantId: row.variantId,
          ...(delta !== undefined ? { delta } : {}),
          ...(setStock !== undefined ? { setStock } : {}),
          reason,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not update stock.");
      setMessage(
        `${data.title} (${data.variantLabel}): ${data.previousStock} → ${data.newStock}`
      );
      await loadInventory();
    } catch (err) {
      setError(err?.message || "Stock update failed.");
    } finally {
      setBusyKey("");
    }
  }

  async function handleBulkRestock() {
    if (selectedKeys.size === 0 || bulkBusy) return;
    const amt = Number(bulkAmount);
    if (!Number.isInteger(amt) || amt < 0) {
      setError("Enter a valid non-negative integer amount.");
      return;
    }

    setBulkBusy(true);
    setError("");
    setMessage("");
    try {
      const headers = await authHeaders();
      const items = skus
        .filter((r) => selectedKeys.has(r.skuKey))
        .map((r) => ({ gameId: r.gameId, variantId: r.variantId }));

      const res = await fetch(apiUrl("/api/admin/inventory/bulk-restock"), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...headers,
        },
        body: JSON.stringify({
          items,
          mode: bulkMode,
          amount: amt,
          reason: bulkReason.trim() || "Bulk restock",
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Bulk restock failed.");
      setMessage(`Updated stock on ${data.updatedSkus} SKU(s).`);
      setSelectedKeys(new Set());
      await loadInventory();
    } catch (err) {
      setError(err?.message || "Bulk restock failed.");
    } finally {
      setBulkBusy(false);
    }
  }

  async function handleExport() {
    if (exportBusy) return;
    setExportBusy(true);
    setError("");
    try {
      const headers = await authHeaders();
      const params = new URLSearchParams();
      if (platform !== "all") params.set("platform", platform);
      if (statusFilter !== "all") params.set("status", statusFilter);
      if (search.trim()) params.set("q", search.trim());

      const res = await fetch(
        apiUrl(`/api/admin/inventory/export?${params.toString()}`),
        { headers }
      );
      if (!res.ok) throw new Error("Export failed.");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `saffron-inventory-${new Date().toISOString().slice(0, 10)}.xlsx`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err?.message || "Could not export inventory.");
    } finally {
      setExportBusy(false);
    }
  }

  return (
    <main className="mx-auto max-w-7xl space-y-6 px-3 py-6 sm:px-6 sm:py-8">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-extrabold text-primary sm:text-3xl">
            <Boxes className="h-7 w-7 text-accent" />
            Inventory Management
          </h1>
          <p className="mt-1 text-sm text-secondary">
            Track SKU &amp; variant stock, pending order reservations, bulk restocks, and movement ledger.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExport}
            disabled={exportBusy}
            className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-glass-border bg-card px-4 py-2.5 text-xs font-semibold text-primary transition hover:border-accent disabled:opacity-50"
          >
            <Download className="h-4 w-4 text-accent" />
            {exportBusy ? "Exporting..." : "Export Inventory (.xlsx)"}
          </button>
          <button
            type="button"
            onClick={() => (tab === "ledger" ? loadLedger() : loadInventory())}
            className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-accent px-4 py-2.5 text-xs font-bold text-white transition hover:bg-accent-hover"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
        </div>
      </header>

      {/* KPI Cards */}
      {summary && (
        <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          <div className="rounded-xl border border-glass-border bg-card p-4">
            <p className="text-xs text-secondary">Total SKUs</p>
            <p className="mt-1 text-2xl font-black text-primary">
              {summary.totalSkus}
            </p>
            <p className="mt-0.5 text-[11px] text-secondary">
              Across {summary.totalTitles} titles
            </p>
          </div>
          <div className="rounded-xl border border-glass-border bg-card p-4">
            <p className="text-xs text-secondary">Units in Stock</p>
            <p className="mt-1 text-2xl font-black text-emerald-400">
              {summary.totalUnitsInStock.toLocaleString("en-IN")}
            </p>
            <p className="mt-0.5 flex items-center gap-1 text-[11px] text-emerald-300">
              <CheckCircle2 className="h-3 w-3" /> {summary.healthyCount} healthy SKUs
            </p>
          </div>
          <div className="rounded-xl border border-glass-border bg-card p-4">
            <p className="text-xs text-secondary">Reserved (Pending)</p>
            <p className="mt-1 text-2xl font-black text-sky-400">
              {summary.totalReservedUnits}
            </p>
            <p className="mt-0.5 flex items-center gap-1 text-[11px] text-secondary">
              <Clock3 className="h-3 w-3" /> Held in unpaid orders
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setTab("skus");
              setStatusFilter(statusFilter === "low" ? "all" : "low");
            }}
            className="cursor-pointer rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-left transition hover:border-amber-400"
          >
            <p className="text-xs text-amber-200">Low Stock (1–5)</p>
            <p className="mt-1 text-2xl font-black text-amber-300">
              {summary.lowStockCount}
            </p>
            <p className="mt-0.5 flex items-center gap-1 text-[11px] text-amber-200">
              <AlertTriangle className="h-3 w-3" /> Click to filter
            </p>
          </button>
          <button
            type="button"
            onClick={() => {
              setTab("skus");
              setStatusFilter(statusFilter === "out" ? "all" : "out");
            }}
            className="cursor-pointer rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-left transition hover:border-red-400"
          >
            <p className="text-xs text-red-200">Out of Stock (0)</p>
            <p className="mt-1 text-2xl font-black text-red-300">
              {summary.outOfStockCount}
            </p>
            <p className="mt-0.5 flex items-center gap-1 text-[11px] text-red-200">
              <PackageX className="h-3 w-3" /> Click to filter
            </p>
          </button>
        </section>
      )}

      {error && (
        <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-3.5 text-sm text-red-200">
          {error}
        </div>
      )}
      {message && (
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3.5 text-sm text-emerald-200">
          {message}
        </div>
      )}

      {/* Tabs */}
      <div className="flex items-center gap-2 border-b border-glass-border pb-3">
        <button
          type="button"
          onClick={() => setTab("skus")}
          className={`inline-flex cursor-pointer items-center gap-2 rounded-lg px-4 py-2 text-xs font-bold transition ${
            tab === "skus"
              ? "bg-accent text-white"
              : "border border-glass-border bg-card text-secondary hover:text-primary"
          }`}
        >
          <Boxes className="h-4 w-4" />
          SKU Stock Matrix ({skus.length})
        </button>
        <button
          type="button"
          onClick={() => setTab("ledger")}
          className={`inline-flex cursor-pointer items-center gap-2 rounded-lg px-4 py-2 text-xs font-bold transition ${
            tab === "ledger"
              ? "bg-accent text-white"
              : "border border-glass-border bg-card text-secondary hover:text-primary"
          }`}
        >
          <History className="h-4 w-4" />
          Stock Movement Ledger
        </button>
      </div>

      {tab === "skus" ? (
        <>
          {/* Filters */}
          <div className="grid gap-3 rounded-2xl border border-glass-border bg-card p-4 sm:grid-cols-12">
            <label className="flex items-center gap-2 rounded-lg border border-glass-border bg-background px-3 py-2 sm:col-span-6">
              <Search className="h-4 w-4 text-secondary" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search title, variant, publisher, genre..."
                className="w-full bg-transparent text-sm text-primary outline-none placeholder:text-secondary"
              />
            </label>
            <select
              value={platform}
              onChange={(e) => setPlatform(e.target.value)}
              className="rounded-lg border border-glass-border bg-background px-3 py-2 text-sm text-primary sm:col-span-3"
            >
              <option value="all">All Platforms</option>
              <option value="PC">PC</option>
              <option value="PlayStation">PlayStation</option>
              <option value="Xbox">Xbox</option>
              <option value="Subscriptions">Subscriptions</option>
            </select>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-lg border border-glass-border bg-background px-3 py-2 text-sm text-primary sm:col-span-3"
            >
              <option value="all">All Stock Status</option>
              <option value="healthy">Healthy (&gt;5)</option>
              <option value="low">Low Stock (1–5)</option>
              <option value="out">Out of Stock (0)</option>
            </select>
          </div>

          {/* Bulk Restock Toolbar */}
          {selectedKeys.size > 0 && (
            <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-accent/40 bg-accent/10 p-4 text-xs">
              <strong className="text-accent">
                {selectedKeys.size} SKU(s) selected
              </strong>
              <select
                value={bulkMode}
                onChange={(e) => setBulkMode(e.target.value)}
                className="rounded-lg border border-glass-border bg-card px-2.5 py-1.5 text-primary"
              >
                <option value="add">Add Stock (+)</option>
                <option value="set">Set Exact Stock (=)</option>
              </select>
              <input
                type="number"
                min={0}
                value={bulkAmount}
                onChange={(e) => setBulkAmount(e.target.value)}
                className="w-24 rounded-lg border border-glass-border bg-card px-2.5 py-1.5 text-primary"
              />
              <input
                value={bulkReason}
                onChange={(e) => setBulkReason(e.target.value)}
                placeholder="Reason (e.g. Restock batch)"
                className="min-w-44 flex-1 rounded-lg border border-glass-border bg-card px-2.5 py-1.5 text-primary"
              />
              <button
                type="button"
                disabled={bulkBusy}
                onClick={handleBulkRestock}
                className="cursor-pointer rounded-lg bg-accent px-4 py-1.5 font-bold text-white transition hover:bg-accent-hover disabled:opacity-50"
              >
                {bulkBusy ? "Applying..." : "Apply Bulk Restock"}
              </button>
            </div>
          )}

          {/* Inventory Table */}
          <div className="overflow-x-auto rounded-2xl border border-glass-border bg-card">
            <table className="w-full min-w-[820px] text-left text-xs">
              <thead className="border-b border-glass-border bg-background/60 text-[11px] uppercase tracking-wider text-secondary">
                <tr>
                  <th className="p-3">
                    <input
                      type="checkbox"
                      checked={allVisibleSelected}
                      onChange={toggleSelectAll}
                      aria-label="Select all visible SKUs"
                    />
                  </th>
                  <th className="p-3">Game &amp; Edition</th>
                  <th className="p-3">Platform</th>
                  <th className="p-3">Price</th>
                  <th className="p-3">Stock</th>
                  <th className="p-3">Reserved</th>
                  <th className="p-3">Status</th>
                  <th className="p-3 text-right">Quick Adjust</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-glass-border/50">
                {loading ? (
                  <tr>
                    <td colSpan={8} className="p-8 text-center text-secondary">
                      Loading inventory...
                    </td>
                  </tr>
                ) : skus.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="p-8 text-center text-secondary">
                      No SKUs match these filters.
                    </td>
                  </tr>
                ) : (
                  skus.map((row) => {
                    const isBusy = busyKey === row.skuKey;
                    return (
                      <tr key={row.skuKey} className="hover:bg-background/40">
                        <td className="p-3">
                          <input
                            type="checkbox"
                            checked={selectedKeys.has(row.skuKey)}
                            onChange={() => toggleOne(row.skuKey)}
                            aria-label={`Select ${row.title}`}
                          />
                        </td>
                        <td className="p-3">
                          <p className="font-bold text-primary">{row.title}</p>
                          <p className="text-[11px] text-secondary">
                            {row.variantLabel}
                            {row.publisher ? ` · ${row.publisher}` : ""}
                          </p>
                        </td>
                        <td className="p-3">
                          <span className="rounded border border-glass-border bg-elevated px-2 py-0.5 text-[11px] font-semibold text-primary">
                            {row.platform}
                            {row.edition && row.edition !== row.variantLabel
                              ? ` · ${row.edition}`
                              : ""}
                          </span>
                        </td>
                        <td className="p-3 font-semibold text-primary">
                          ₹{row.price.toLocaleString("en-IN")}
                        </td>
                        <td className="p-3 font-mono text-sm font-bold text-primary">
                          {row.stockCount}
                        </td>
                        <td className="p-3 font-mono text-secondary">
                          {row.reservedCount}
                        </td>
                        <td className="p-3">
                          <span
                            className={`inline-block rounded-full border px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                              STATUS_BADGES[row.status]
                            }`}
                          >
                            {STATUS_LABELS[row.status]}
                          </span>
                        </td>
                        <td className="p-3">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              disabled={isBusy || row.stockCount <= 0}
                              onClick={() => handleAdjust(row, { delta: -1 })}
                              className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded border border-glass-border bg-background text-primary hover:border-accent disabled:opacity-40"
                              title="Decrease by 1"
                            >
                              <Minus className="h-3 w-3" />
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleAdjust(row, { delta: 1 })}
                              className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded border border-glass-border bg-background text-primary hover:border-accent disabled:opacity-40"
                              title="Increase by 1"
                            >
                              <Plus className="h-3 w-3" />
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleAdjust(row, { delta: 5, reason: "Quick +5 restock" })}
                              className="h-7 cursor-pointer rounded border border-glass-border bg-background px-2 font-semibold text-accent hover:border-accent disabled:opacity-40"
                            >
                              +5
                            </button>
                            <input
                              type="number"
                              min={0}
                              value={customDrafts[row.skuKey] ?? ""}
                              onChange={(e) =>
                                setCustomDrafts((prev) => ({
                                  ...prev,
                                  [row.skuKey]: e.target.value,
                                }))
                              }
                              placeholder="Set"
                              className="h-7 w-14 rounded border border-glass-border bg-background px-1.5 text-center text-primary"
                            />
                            <button
                              type="button"
                              disabled={
                                isBusy ||
                                customDrafts[row.skuKey] === undefined ||
                                customDrafts[row.skuKey] === ""
                              }
                              onClick={() =>
                                handleAdjust(row, {
                                  setStock: Number(customDrafts[row.skuKey]),
                                  reason: "Manual exact count",
                                })
                              }
                              className="h-7 cursor-pointer rounded bg-accent px-2.5 font-bold text-white hover:bg-accent-hover disabled:opacity-40"
                            >
                              Save
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-glass-border bg-card">
          <table className="w-full min-w-[700px] text-left text-xs">
            <thead className="border-b border-glass-border bg-background/60 text-[11px] uppercase tracking-wider text-secondary">
              <tr>
                <th className="p-3">Time</th>
                <th className="p-3">Game / SKU</th>
                <th className="p-3">Change</th>
                <th className="p-3">Stock</th>
                <th className="p-3">Reason</th>
                <th className="p-3">Admin</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-glass-border/50">
              {ledgerLoading ? (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-secondary">
                    Loading ledger...
                  </td>
                </tr>
              ) : ledger.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-secondary">
                    No stock adjustments recorded yet.
                  </td>
                </tr>
              ) : (
                ledger.map((entry) => (
                  <tr key={entry.id}>
                    <td className="p-3 text-secondary">
                      {entry.createdAt
                        ? new Date(entry.createdAt).toLocaleString("en-IN")
                        : "—"}
                    </td>
                    <td className="p-3">
                      <span className="font-bold text-primary">
                        {entry.title}
                      </span>{" "}
                      <span className="text-secondary">
                        ({entry.variantLabel || "Standard"})
                      </span>
                    </td>
                    <td
                      className={`p-3 font-mono font-bold ${
                        entry.delta >= 0 ? "text-emerald-400" : "text-red-400"
                      }`}
                    >
                      {entry.delta >= 0 ? `+${entry.delta}` : entry.delta}
                    </td>
                    <td className="p-3 font-mono text-primary">
                      {entry.previousStock} → {entry.newStock}
                    </td>
                    <td className="p-3 text-secondary">{entry.reason}</td>
                    <td className="p-3 text-secondary">
                      {entry.adminEmail || entry.adminUid || "Admin"}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}
    </main>
  );
}
