import zlib from "node:zlib";

const MIN_COMPRESS_BYTES = 1024;

function isCompressible(contentType) {
  if (!contentType) return false;
  const ct = String(contentType).toLowerCase();
  return (
    ct.includes("application/json") ||
    ct.includes("text/") ||
    ct.includes("application/javascript") ||
    ct.includes("image/svg+xml")
  );
}

/**
 * Express middleware enabling Brotli (br) with gzip fallback for JSON/text payloads.
 */
export function brotliCompression() {
  return (req, res, next) => {
    const acceptEncoding = String(req.headers["accept-encoding"] || "");
    const useBrotli = /\bbr\b/i.test(acceptEncoding);
    const useGzip = !useBrotli && /\bgzip\b/i.test(acceptEncoding);

    if ((!useBrotli && !useGzip) || req.method === "HEAD") {
      return next();
    }

    const originalJson = res.json.bind(res);
    const originalSend = res.send.bind(res);

    function sendCompressed(payload) {
      if (res.headersSent) return res;
      const contentType = res.getHeader("Content-Type");
      if (
        res.getHeader("Content-Encoding") ||
        !isCompressible(contentType)
      ) {
        return originalSend(payload);
      }

      const buf = Buffer.isBuffer(payload)
        ? payload
        : Buffer.from(String(payload ?? ""), "utf8");

      if (buf.length < MIN_COMPRESS_BYTES) {
        return originalSend(buf);
      }

      const compressFn = useBrotli ? zlib.brotliCompress : zlib.gzip;
      const encoding = useBrotli ? "br" : "gzip";

      compressFn(buf, (err, compressed) => {
        if (res.headersSent) return;
        if (err || !compressed) {
          return originalSend(buf);
        }
        res.setHeader("Content-Encoding", encoding);
        res.setHeader("Vary", "Accept-Encoding");
        res.removeHeader("Content-Length");
        return originalSend(compressed);
      });

      return res;
    }

    res.json = (body) => {
      if (res.headersSent) return res;
      if (!res.getHeader("Content-Type")) {
        res.setHeader("Content-Type", "application/json; charset=utf-8");
      }
      return sendCompressed(JSON.stringify(body));
    };

    res.send = (body) => {
      if (res.headersSent) return res;
      if (typeof body === "string" || Buffer.isBuffer(body)) {
        return sendCompressed(body);
      }
      return originalSend(body);
    };

    return next();
  };
}
