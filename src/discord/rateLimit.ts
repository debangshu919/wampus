export class RateLimiter {
  private readonly attempts = new Map<string, number[]>();
  private readonly notifiedUntil = new Map<string, number>();

  constructor(
    private readonly maxAttempts: number,
    private readonly windowMs: number,
  ) {}

  tryConsume(key: string, now = Date.now()): boolean {
    const earliest = now - this.windowMs;
    const recent = (this.attempts.get(key) ?? []).filter(
      (timestamp) => timestamp > earliest,
    );

    if (recent.length >= this.maxAttempts) {
      this.attempts.set(key, recent);
      return false;
    }

    recent.push(now);
    this.attempts.set(key, recent);
    return true;
  }

  /** Returns true once per blocked window so callers do not spam cooldown replies. */
  shouldNotify(key: string, now = Date.now()): boolean {
    const notifiedUntil = this.notifiedUntil.get(key) ?? 0;
    if (notifiedUntil > now) return false;
    this.notifiedUntil.set(key, now + this.windowMs);
    return true;
  }
}
