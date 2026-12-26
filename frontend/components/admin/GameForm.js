
"use client";

import { useEffect, useRef, useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { apiUrl } from "@/lib/api";
import { uploadAdminImageToCloudinary } from "@/lib/cloudinaryUpload";

const MAX_IMAGE_SIZE = 5 * 1024 * 1024;
const ALLOWED_TYPES = ["image/jpeg", "image/png", "image/webp"];

const EMPTY_FORM = {
  title: "",
  description: "",
  price: "",
  originalPrice: "",
  platform: "PC",
  edition: "Standard",
  publisher: "",
  releaseYear: "",
  trailerUrl: "",
  deliveryTerms: "",
  requirements: "",
  screenshotsText: "",
  variants: [],
  imageUrl: "",
  category: "",
  stockCount: "",
  featured: false,
  draft: false,
  upcoming: false,
};

export default function GameForm({
  game,
  onSave,
  onClose,
  isEditing,
}) {
  const { firebaseUser } = useAuth();

  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadingScreenshots, setUploadingScreenshots] = useState(false);
  const [formData, setFormData] = useState(EMPTY_FORM);
  const [imagePreview, setImagePreview] = useState(null);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const fileInputRef = useRef(null);
  const previewObjectUrlRef = useRef(null);

  useEffect(() => {
    if (game && isEditing) {
      setFormData({
        title: game.title || "",
        description: game.description || "",
        price:
          game.price !== undefined && game.price !== null
            ? String(game.price)
            : "",
        originalPrice:
          game.originalPrice !== undefined && game.originalPrice !== null
            ? String(game.originalPrice)
            : "",
        platform: game.platform || "PC",
        edition: game.edition || "Standard",
        publisher: game.publisher || "",
        releaseYear:
          game.releaseYear !== undefined && game.releaseYear !== null
            ? String(game.releaseYear)
            : "",
        trailerUrl: game.trailerUrl || "",
        deliveryTerms: game.deliveryTerms || "",
        requirements: game.requirements || "",
        screenshotsText: Array.isArray(game.screenshots)
          ? game.screenshots.join("\n")
          : "",
        variants: Array.isArray(game.variants) ? game.variants : [],
        imageUrl: game.imageUrl || "",
        category: game.category || "",
        stockCount:
          game.stockCount !== undefined && game.stockCount !== null
            ? String(game.stockCount)
            : "",
        featured: Boolean(game.featured),
        draft: Boolean(game.draft),
        upcoming: Boolean(game.upcoming),
      });

      setImagePreview(game.imageUrl || null);
    } else {
      setFormData(EMPTY_FORM);
      setImagePreview(null);
    }

    setError("");
    setSuccess("");
  }, [game, isEditing]);

  useEffect(() => {
    return () => {
      if (previewObjectUrlRef.current) {
        URL.revokeObjectURL(previewObjectUrlRef.current);
      }
    };
  }, []);

  const updateField = (field, value) => {
    setFormData((previous) => ({
      ...previous,
      [field]: value,
    }));
  };

  const setLocalPreview = (file) => {
    if (previewObjectUrlRef.current) {
      URL.revokeObjectURL(previewObjectUrlRef.current);
    }

    const objectUrl = URL.createObjectURL(file);
    previewObjectUrlRef.current = objectUrl;
    setImagePreview(objectUrl);
  };

  const handleImageChange = async (event) => {
    const file = event.target.files?.[0];

    // Allow selecting the same file again after a failed upload.
    event.target.value = "";

    if (!file) return;

    setError("");
    setSuccess("");

    if (!ALLOWED_TYPES.includes(file.type)) {
      setError("Choose a JPG, PNG, or WebP image.");
      return;
    }

    if (file.size <= 0 || file.size > MAX_IMAGE_SIZE) {
      setError("The image must be larger than 0 bytes and no larger than 5 MB.");
      return;
    }

    setLocalPreview(file);
    updateField("imageUrl", "");

    await handleImageUpload(file);
  };

  const handleImageUpload = async (file) => {
    if (!firebaseUser) {
      setError("Your session has expired. Sign in again.");
      return;
    }

    setUploading(true);
    setError("");
    setSuccess("");

    try {
      const secureUrl = await uploadAdminImageToCloudinary(file, firebaseUser);
      updateField("imageUrl", secureUrl);
      setImagePreview(secureUrl);
      setSuccess("Image uploaded successfully to Cloudinary.");
    } catch (uploadError) {
      console.error("Cloudinary upload error:", uploadError);

      updateField("imageUrl", "");

      // If editing an existing game, restore its previous saved image.
      if (isEditing && game?.imageUrl) {
        setImagePreview(game.imageUrl);
      }

      setError(
        uploadError instanceof Error
          ? uploadError.message
          : "Image upload failed. Please try again."
      );
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async (event) => {
    event.preventDefault();

    if (saving || uploading) {
      setError("Wait for the current operation to finish.");
      return;
    }

    setError("");
    setSuccess("");

    const title = formData.title.trim();
    const description = formData.description.trim();
    const category = formData.category.trim();
    const price = Number(formData.price);
    const stockCount = Number(formData.stockCount);
    const imageUrl = formData.imageUrl || (isEditing ? game?.imageUrl : "");

    if (!title) {
      setError("Game title is required.");
      return;
    }

    if (!description) {
      setError("Game description is required.");
      return;
    }

    if (
      formData.price.trim() === "" ||
      !Number.isFinite(price) ||
      price < 0
    ) {
      setError("Enter a valid non-negative price.");
      return;
    }

    if (!category) {
      setError("Please select a category.");
      return;
    }

    if (
      formData.stockCount.trim() === "" ||
      !Number.isSafeInteger(stockCount) ||
      stockCount < 0
    ) {
      setError("Stock count must be a non-negative whole number.");
      return;
    }

    if (!imageUrl) {
      setError("Upload a game cover image before saving.");
      return;
    }

    if (!firebaseUser) {
      setError("Your session has expired. Sign in again.");
      return;
    }

    if (isEditing && !game?.id) {
      setError("The game ID is missing. Close the form and try again.");
      return;
    }

    setSaving(true);

    try {
      const gameData = {
        title,
        description,
        price,
        originalPrice: formData.originalPrice
          ? Number(formData.originalPrice)
          : null,
        platform: formData.platform || "PC",
        edition: formData.edition || "Standard",
        publisher: formData.publisher.trim(),
        releaseYear: formData.releaseYear
          ? Number(formData.releaseYear)
          : null,
        trailerUrl: formData.trailerUrl.trim(),
        deliveryTerms: formData.deliveryTerms.trim(),
        requirements: formData.requirements.trim(),
        screenshots: formData.screenshotsText
          .split(/[\n,]/)
          .map((u) => u.trim())
          .filter((u) => u.startsWith("http")),
        variants: formData.variants || [],
        imageUrl,
        category,
        stockCount,
        featured: Boolean(formData.featured),
        draft: Boolean(formData.draft),
        upcoming: Boolean(formData.upcoming),
        updatedAt: new Date().toISOString(),
      };

      if (!isEditing) {
        gameData.createdAt = new Date().toISOString();
      }

      const token = await firebaseUser.getIdToken();

      const response = await fetch(apiUrl("/api/admin/games"), {
        method: isEditing ? "PATCH" : "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(
          isEditing
            ? { gameId: game.id, game: gameData }
            : { game: gameData }
        ),
      });

      const result = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(
          result.error || `Could not save game (${response.status}).`
        );
      }

      setSuccess(
        isEditing ? "Game updated successfully!" : "Game added successfully!"
      );

      if (!isEditing) {
        setFormData(EMPTY_FORM);
        setImagePreview(null);

        if (previewObjectUrlRef.current) {
          URL.revokeObjectURL(previewObjectUrlRef.current);
          previewObjectUrlRef.current = null;
        }
      }

      // Close only after the API confirms success.
      onSave?.();
      onClose?.();
    } catch (saveError) {
      console.error("Game save error:", saveError);

      setError(
        saveError instanceof Error
          ? saveError.message
          : "Could not save the game. Please try again."
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-xl font-bold text-accent">
          {isEditing ? "Edit Game" : "Add New Game"}
        </h2>

        <button
          type="button"
          onClick={onClose}
          disabled={saving || uploading}
          className="rounded-lg px-3 py-2 text-sm text-secondary hover:bg-white/10 disabled:opacity-50"
        >
          Close
        </button>
      </div>

      <form
        onSubmit={handleSubmit}
        className="space-y-4"
        aria-busy={uploading || saving}
      >
        <div>
          <label className="mb-1 block text-sm font-medium text-secondary">
            Game Title
          </label>
          <input
            type="text"
            value={formData.title}
            onChange={(event) => updateField("title", event.target.value)}
            placeholder="Enter game title"
            className="w-full rounded-lg border border-glass-border bg-card/50 px-3 py-2 text-primary"
            maxLength={200}
            required
          />
        </div>

        <div>
          <label className="mb-1 block text-sm font-medium text-secondary">
            Description
          </label>
          <textarea
            value={formData.description}
            onChange={(event) =>
              updateField("description", event.target.value)
            }
            placeholder="Describe the game..."
            rows={4}
            maxLength={10000}
            className="w-full rounded-lg border border-glass-border bg-card/50 px-3 py-2 text-primary"
            required
          />
        </div>

        <div>
          <label className="mb-1 block text-sm font-medium text-secondary">
            Price (₹)
          </label>
          <input
            type="number"
            value={formData.price}
            onChange={(event) => updateField("price", event.target.value)}
            min="0"
            step="0.01"
            placeholder="Enter price"
            className="w-full rounded-lg border border-glass-border bg-card/50 px-3 py-2 text-primary"
            required
          />
        </div>

        <div>
          <label className="mb-1 block text-sm font-medium text-secondary">
            Category
          </label>
          <select
            value={formData.category}
            onChange={(event) => updateField("category", event.target.value)}
            className="w-full rounded-lg border border-glass-border bg-card/50 px-3 py-2 text-primary"
            required
          >
            <option value="">Select a category</option>
            <option value="Action">Action</option>
            <option value="Adventure">Adventure</option>
            <option value="RPG">RPG</option>
            <option value="Sports">Sports</option>
            <option value="Racing">Racing</option>
            <option value="Strategy">Strategy</option>
            <option value="Simulation">Simulation</option>
            <option value="Indie">Indie</option>
          </select>
        </div>

        <div>
          <label className="mb-1 block text-sm font-medium text-secondary">
            Stock Count
          </label>
          <input
            type="number"
            value={formData.stockCount}
            onChange={(event) =>
              updateField("stockCount", event.target.value)
            }
            min="0"
            step="1"
            placeholder="Enter stock count"
            className="w-full rounded-lg border border-glass-border bg-card/50 px-3 py-2 text-primary"
            required
          />
        </div>

        <div>
          <label className="mb-1 block text-sm font-medium text-secondary">
            Game Cover Image
          </label>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={handleImageChange}
            className="block w-full text-sm text-secondary file:mr-3 file:rounded-lg file:border-0 file:bg-accent/20 file:px-4 file:py-2 file:text-accent"
          />

          <p className="mt-1 text-xs text-secondary">
            JPG, PNG, or WebP · Maximum 5 MB
          </p>

          {uploading && (
            <div
              className="mt-3 h-2 overflow-hidden rounded-full bg-white/10"
              role="status"
              aria-live="polite"
            >
              <div className="h-full w-2/3 animate-pulse rounded-full bg-accent" />
              <p className="mt-2 text-sm text-secondary">
                Uploading image to Cloudinary…
              </p>
            </div>
          )}

          {imagePreview && (
            <div className="mt-3">
              <img
                src={imagePreview}
                alt="Game cover preview"
                className="h-48 w-full rounded-lg border border-glass-border object-contain"
              />
            </div>
          )}
        </div>

        <label className="flex items-center gap-2 text-sm text-secondary">
          <input
            type="checkbox"
            checked={formData.featured}
            onChange={(event) =>
              updateField("featured", event.target.checked)
            }
            className="h-4 w-4"
          />
          Featured Game
        </label>

        <label className="flex items-center gap-2 text-sm text-secondary">
          <input
            type="checkbox"
            checked={formData.draft}
            onChange={(event) => updateField("draft", event.target.checked)}
            className="h-4 w-4"
          />
          Hide from public (Draft)
        </label>

        <label className="flex items-center gap-2 text-sm text-secondary">
          <input
            type="checkbox"
            checked={formData.upcoming}
            onChange={(event) => updateField("upcoming", event.target.checked)}
            className="h-4 w-4"
          />
          Upcoming game (enable pre-order in store)
        </label>

        {/* Extended Metadata & Variants */}
        <details className="rounded-xl border border-glass-border bg-background/60 p-4 text-xs">
          <summary className="cursor-pointer font-semibold text-accent">
            Platform, Original Price, Variants &amp; Media (Optional)
          </summary>

          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-secondary">Platform</label>
              <select
                value={formData.platform}
                onChange={(e) => updateField("platform", e.target.value)}
                className="w-full rounded-lg border border-glass-border bg-card px-3 py-2 text-primary"
              >
                <option value="PC">PC</option>
                <option value="PlayStation">PlayStation</option>
                <option value="Xbox">Xbox</option>
                <option value="Subscriptions">Subscriptions</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-secondary">Edition</label>
              <input
                value={formData.edition}
                onChange={(e) => updateField("edition", e.target.value)}
                placeholder="Standard, Deluxe..."
                className="w-full rounded-lg border border-glass-border bg-card px-3 py-2 text-primary"
              />
            </div>
            <div>
              <label className="mb-1 block text-secondary">
                Original Price (MRP ₹, optional)
              </label>
              <input
                type="number"
                min={0}
                value={formData.originalPrice}
                onChange={(e) => updateField("originalPrice", e.target.value)}
                placeholder="e.g. 2999"
                className="w-full rounded-lg border border-glass-border bg-card px-3 py-2 text-primary"
              />
            </div>
            <div>
              <label className="mb-1 block text-secondary">Publisher</label>
              <input
                value={formData.publisher}
                onChange={(e) => updateField("publisher", e.target.value)}
                placeholder="e.g. Rockstar Games"
                className="w-full rounded-lg border border-glass-border bg-card px-3 py-2 text-primary"
              />
            </div>
            <div>
              <label className="mb-1 block text-secondary">Release Year</label>
              <input
                type="number"
                min={1980}
                max={2035}
                value={formData.releaseYear}
                onChange={(e) => updateField("releaseYear", e.target.value)}
                placeholder="e.g. 2025"
                className="w-full rounded-lg border border-glass-border bg-card px-3 py-2 text-primary"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-secondary">
                YouTube Trailer URL (optional)
              </label>
              <input
                value={formData.trailerUrl}
                onChange={(e) => updateField("trailerUrl", e.target.value)}
                placeholder="https://www.youtube.com/watch?v=..."
                className="w-full rounded-lg border border-glass-border bg-card px-3 py-2 text-primary"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-secondary">
                Delivery Terms (optional)
              </label>
              <input
                value={formData.deliveryTerms}
                onChange={(e) => updateField("deliveryTerms", e.target.value)}
                placeholder="e.g. Offline Steam account access via verified order"
                className="w-full rounded-lg border border-glass-border bg-card px-3 py-2 text-primary"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-secondary">
                System Requirements (optional)
              </label>
              <textarea
                rows={2}
                value={formData.requirements}
                onChange={(e) => updateField("requirements", e.target.value)}
                placeholder="OS, RAM, GPU, Storage..."
                className="w-full rounded-lg border border-glass-border bg-card p-2 text-primary"
              />
            </div>
            <div className="sm:col-span-2">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <label className="text-secondary">
                  Game Screenshots (Cloudinary Upload)
                </label>
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-glass-border bg-card px-3 py-1.5 text-xs font-semibold text-primary transition hover:border-accent">
                  {uploadingScreenshots
                    ? "Uploading screenshots..."
                    : "Upload Screenshots"}
                  <input
                    type="file"
                    multiple
                    accept="image/jpeg,image/png,image/webp"
                    disabled={uploadingScreenshots}
                    onChange={async (e) => {
                      const files = Array.from(e.target.files || []);
                      e.target.value = "";
                      if (files.length === 0) return;
                      setUploadingScreenshots(true);
                      setError("");
                      setSuccess("");
                      try {
                        const uploadedUrls = [];
                        for (const file of files) {
                          const url = await uploadAdminImageToCloudinary(
                            file,
                            firebaseUser
                          );
                          uploadedUrls.push(url);
                        }
                        const existing = formData.screenshotsText
                          .split("\n")
                          .map((s) => s.trim())
                          .filter(Boolean);
                        updateField(
                          "screenshotsText",
                          [...existing, ...uploadedUrls].join("\n")
                        );
                        setSuccess(
                          `${uploadedUrls.length} screenshot${uploadedUrls.length > 1 ? "s" : ""} uploaded to Cloudinary.`
                        );
                      } catch (err) {
                        setError(
                          err?.message || "Screenshot upload failed."
                        );
                      } finally {
                        setUploadingScreenshots(false);
                      }
                    }}
                    className="hidden"
                  />
                </label>
              </div>
              {(() => {
                const shots = formData.screenshotsText
                  .split("\n")
                  .map((s) => s.trim())
                  .filter(Boolean);
                if (shots.length === 0) {
                  return (
                    <p className="rounded-lg border border-dashed border-glass-border p-3 text-xs text-secondary">
                      No screenshots uploaded yet. Upload JPG, PNG, or WebP files (max 5 MB each).
                    </p>
                  );
                }
                return (
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {shots.map((url, idx) => (
                      <div
                        key={`${url}-${idx}`}
                        className="relative overflow-hidden rounded-lg border border-glass-border bg-card"
                      >
                        <img
                          src={url}
                          alt={`Screenshot ${idx + 1}`}
                          className="h-20 w-full object-cover"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const remaining = shots.filter((_, i) => i !== idx);
                            updateField("screenshotsText", remaining.join("\n"));
                          }}
                          className="w-full cursor-pointer bg-red-600/90 py-0.5 text-[11px] font-semibold text-white hover:bg-red-500"
                        >
                          Remove
                        </button>
                      </div>
                    ))}
                  </div>
                );
              })()}
            </div>
          </div>

          {/* Variants */}
          <div className="mt-4 border-t border-glass-border pt-3">
            <div className="mb-2 flex items-center justify-between">
              <span className="font-semibold text-primary">
                Editions / Variants ({(formData.variants || []).length})
              </span>
              <button
                type="button"
                onClick={() =>
                  updateField("variants", [
                    ...(formData.variants || []),
                    {
                      id: `var-${Date.now()}`,
                      label: "",
                      platform: formData.platform || "PC",
                      price: formData.price || "0",
                      stockCount: formData.stockCount || "5",
                    },
                  ])
                }
                className="cursor-pointer rounded border border-accent/40 bg-accent/15 px-2.5 py-1 font-semibold text-accent"
              >
                + Add Variant
              </button>
            </div>
            <div className="space-y-2">
              {(formData.variants || []).map((v, idx) => (
                <div key={v.id || idx} className="grid grid-cols-4 gap-2">
                  <input
                    value={v.label || ""}
                    onChange={(e) => {
                      const next = [...formData.variants];
                      next[idx] = { ...next[idx], label: e.target.value };
                      updateField("variants", next);
                    }}
                    placeholder="Label (e.g. PS5)"
                    className="rounded border border-glass-border bg-card px-2 py-1 text-primary"
                  />
                  <input
                    type="number"
                    value={v.price ?? ""}
                    onChange={(e) => {
                      const next = [...formData.variants];
                      next[idx] = { ...next[idx], price: e.target.value };
                      updateField("variants", next);
                    }}
                    placeholder="Price ₹"
                    className="rounded border border-glass-border bg-card px-2 py-1 text-primary"
                  />
                  <input
                    type="number"
                    value={v.stockCount ?? ""}
                    onChange={(e) => {
                      const next = [...formData.variants];
                      next[idx] = { ...next[idx], stockCount: e.target.value };
                      updateField("variants", next);
                    }}
                    placeholder="Stock"
                    className="rounded border border-glass-border bg-card px-2 py-1 text-primary"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      updateField(
                        "variants",
                        formData.variants.filter((_, i) => i !== idx)
                      )
                    }
                    className="cursor-pointer rounded border border-danger/40 text-danger"
                  >
                    Remove
                  </button>
                </div>
              ))}
            </div>
          </div>
        </details>

        {error && (
          <p role="alert" className="text-sm text-red-500">
            {error}
          </p>
        )}

        {success && (
          <p role="status" className="text-sm text-accent">
            {success}
          </p>
        )}

        <div className="flex justify-center">
          <button
            type="submit"
            disabled={uploading || saving}
            className="rounded-lg border border-accent/30 bg-accent/20 px-6 py-2 text-sm font-medium text-accent transition hover:bg-accent/30 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {uploading
              ? "Uploading image…"
              : saving
                ? "Saving game…"
                : isEditing
                  ? "Update Game"
                  : "Add Game"}
          </button>
        </div>
      </form>
    </div>
  );
}