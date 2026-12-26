import { apiUrl } from "@/lib/api";

const ALLOWED_IMAGE_FORMATS = new Set(["jpg", "jpeg", "png", "webp"]);
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

/**
 * Uploads an admin-selected image file directly to Cloudinary using a
 * server-signed upload signature and returns the verified `secure_url`.
 */
export async function uploadAdminImageToCloudinary(file, firebaseUser) {
  if (!firebaseUser) {
    throw new Error("Your session has expired. Sign in again.");
  }
  if (!file) {
    throw new Error("No image file selected.");
  }

  const format = String(file.name?.split(".").pop() || "").toLowerCase();
  if (!ALLOWED_IMAGE_FORMATS.has(format)) {
    throw new Error("Only JPG, PNG, and WebP images are allowed.");
  }
  if (file.size <= 0 || file.size > MAX_IMAGE_BYTES) {
    throw new Error("Image must be larger than 0 bytes and no larger than 5 MB.");
  }

  const token = await firebaseUser.getIdToken();

  const signatureResponse = await fetch(
    apiUrl("/api/admin/cloudinary-signature"),
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      cache: "no-store",
      body: JSON.stringify({
        size: file.size,
        format,
      }),
    }
  );

  const signature = await signatureResponse.json().catch(() => ({}));
  if (!signatureResponse.ok) {
    throw new Error(signature.error || "Could not authorize the image upload.");
  }

  const {
    cloudName,
    apiKey,
    timestamp,
    publicId,
    signature: uploadSignature,
  } = signature;

  if (!cloudName || !apiKey || !timestamp || !publicId || !uploadSignature) {
    throw new Error("The upload authorization response is incomplete.");
  }

  const uploadBody = new FormData();
  uploadBody.append("file", file);
  uploadBody.append("api_key", apiKey);
  uploadBody.append("timestamp", String(timestamp));
  uploadBody.append("public_id", publicId);
  uploadBody.append("signature", uploadSignature);

  const uploadResponse = await fetch(
    `https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/image/upload`,
    {
      method: "POST",
      body: uploadBody,
    }
  );

  const uploaded = await uploadResponse.json().catch(() => ({}));
  if (!uploadResponse.ok) {
    throw new Error(
      uploaded.error?.message || "Cloudinary image upload failed."
    );
  }

  if (
    typeof uploaded.secure_url !== "string" ||
    !uploaded.secure_url.startsWith("https://res.cloudinary.com/")
  ) {
    throw new Error("Cloudinary returned an invalid image URL.");
  }

  return uploaded.secure_url;
}
