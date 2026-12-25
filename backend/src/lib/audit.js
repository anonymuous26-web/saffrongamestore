import { FieldValue } from "firebase-admin/firestore";
import { adminDb } from "./firebaseAdmin.js";
import { enqueueJob } from "./jobQueue.js";

/**
 * Enqueues an immutable admin audit event on the background job queue so
 * admin HTTP responses return without waiting on secondary logging writes.
 */
export function recordAdminAudit({
  adminUid,
  adminEmail,
  action,
  targetType,
  targetId,
  summary,
  metadata = null,
}) {
  enqueueJob(`audit:${action || "event"}`, async () => {
    await adminDb.collection("adminAuditLogs").add({
      adminUid: adminUid || null,
      adminEmail: adminEmail || null,
      action: String(action || "unknown"),
      targetType: String(targetType || "system"),
      targetId: targetId ? String(targetId) : null,
      summary: String(summary || "").slice(0, 500),
      metadata,
      createdAt: FieldValue.serverTimestamp(),
    });
  });
}
