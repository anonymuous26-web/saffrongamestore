/**
 * Request timeout middleware so hung handlers never keep clients waiting forever.
 */
export function apiTimeout(timeoutMs = 15_000) {
  return (req, res, next) => {
    let timedOut = false;
    const originalJson = res.json.bind(res);

    const timer = setTimeout(() => {
      if (res.headersSent) return;
      timedOut = true;
      res.status(504);
      originalJson({
        error: "Request timed out. Please try again.",
        requestId: req.requestId || null,
      });
    }, timeoutMs);

    res.on("finish", () => clearTimeout(timer));
    res.on("close", () => clearTimeout(timer));

    res.json = (body) => {
      if (timedOut || res.headersSent) return res;
      return originalJson(body);
    };

    return next();
  };
}
