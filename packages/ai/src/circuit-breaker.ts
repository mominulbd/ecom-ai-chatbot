/**
 * Per provider/model circuit breaker (in-process). Opens after `threshold` failures within `windowMs`,
 * stays open for `cooldownMs`, then lets a single trial call through (half-open). A success closes it.
 */
export interface CircuitBreakerOptions {
  threshold?: number;
  windowMs?: number;
  cooldownMs?: number;
  now?: () => number;
}

interface CircuitState {
  failures: number[];
  openedAt: number | null;
  trialInFlight: boolean;
}

export class CircuitBreaker {
  private readonly states = new Map<string, CircuitState>();
  private readonly threshold: number;
  private readonly windowMs: number;
  private readonly cooldownMs: number;
  private readonly now: () => number;

  constructor(opts: CircuitBreakerOptions = {}) {
    this.threshold = opts.threshold ?? 5;
    this.windowMs = opts.windowMs ?? 30_000;
    this.cooldownMs = opts.cooldownMs ?? 30_000;
    this.now = opts.now ?? Date.now;
  }

  private state(key: string): CircuitState {
    let s = this.states.get(key);
    if (!s) {
      s = { failures: [], openedAt: null, trialInFlight: false };
      this.states.set(key, s);
    }
    return s;
  }

  /** True if a call may be attempted now. Marks the half-open trial as in flight. */
  tryAcquire(key: string): boolean {
    const s = this.state(key);
    if (s.openedAt === null) return true;
    if (this.now() - s.openedAt < this.cooldownMs) return false;
    if (s.trialInFlight) return false;
    s.trialInFlight = true;
    return true;
  }

  isOpen(key: string): boolean {
    const s = this.states.get(key);
    return !!s && s.openedAt !== null && this.now() - s.openedAt < this.cooldownMs;
  }

  recordSuccess(key: string): void {
    const s = this.state(key);
    s.failures = [];
    s.openedAt = null;
    s.trialInFlight = false;
  }

  recordFailure(key: string): void {
    const s = this.state(key);
    const now = this.now();
    if (s.openedAt !== null) {
      // Failed half-open trial: re-open for another cooldown.
      s.openedAt = now;
      s.trialInFlight = false;
      return;
    }
    s.failures = s.failures.filter((t) => now - t < this.windowMs);
    s.failures.push(now);
    if (s.failures.length >= this.threshold) {
      s.openedAt = now;
      s.failures = [];
    }
  }
}
