export class CircuitOpenError extends Error {
  constructor(name) {
    super(`Service "${name}" is temporarily unavailable (circuit open).`);
    this.name = "CircuitOpenError";
    this.status = 503;
  }
}

const registry = new Map();

/**
 * 3-state Circuit Breaker (CLOSED -> OPEN -> HALF_OPEN) so a failing
 * external service never cascades into full app downtime.
 */
export function getCircuitBreaker(
  name,
  { failureThreshold = 5, resetTimeoutMs = 30_000 } = {}
) {
  if (registry.has(name)) {
    return registry.get(name);
  }

  let state = "CLOSED";
  let failures = 0;
  let nextAttemptAt = 0;
  let lastError = null;

  const breaker = {
    name,
    async exec(fn) {
      const now = Date.now();

      if (state === "OPEN") {
        if (now < nextAttemptAt) {
          throw new CircuitOpenError(name);
        }
        state = "HALF_OPEN";
      }

      try {
        const result = await fn();
        failures = 0;
        state = "CLOSED";
        lastError = null;
        return result;
      } catch (err) {
        failures += 1;
        lastError = err?.message || String(err);
        if (state === "HALF_OPEN" || failures >= failureThreshold) {
          state = "OPEN";
          nextAttemptAt = Date.now() + resetTimeoutMs;
        }
        throw err;
      }
    },
    getState() {
      if (state === "OPEN" && Date.now() >= nextAttemptAt) {
        return "HALF_OPEN";
      }
      return state;
    },
    snapshot() {
      return {
        name,
        state: this.getState(),
        failures,
        lastError,
        nextAttemptAt: state === "OPEN" ? new Date(nextAttemptAt).toISOString() : null,
      };
    },
    reset() {
      state = "CLOSED";
      failures = 0;
      nextAttemptAt = 0;
      lastError = null;
    },
  };

  registry.set(name, breaker);
  return breaker;
}

export function getAllCircuitBreakersStatus() {
  return [...registry.values()].map((b) => b.snapshot());
}
