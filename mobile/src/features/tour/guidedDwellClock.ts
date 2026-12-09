export const DEFAULT_GUIDED_DWELL_MS = 15_000;

function defaultMonotonicNow(): number {
  return typeof globalThis.performance?.now === 'function'
    ? globalThis.performance.now()
    : Date.now();
}

/**
 * Owns one deterministic guided-tour dwell timer across pause/resume and step transitions.
 * Uses a dynamic monotonic clock by default (Hermes `performance.now` with `Date.now` fallback)
 * and releases all timer/callback references on pause, reset, and disposal.
 */
export class GuidedDwellClock {
  private readonly dwellMs: number;
  private key: string | null = null;
  private remainingMs: number;
  private deadline: number | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private callback: (() => void) | null = null;
  private generation = 0;

  constructor(
    private readonly now: () => number = defaultMonotonicNow,
    dwellMs: number = DEFAULT_GUIDED_DWELL_MS,
  ) {
    this.dwellMs = Number.isFinite(dwellMs) && dwellMs >= 0 ? dwellMs : DEFAULT_GUIDED_DWELL_MS;
    this.remainingMs = this.dwellMs;
  }

  reset(key: string | null): void {
    this.clearTimer();
    this.key = key;
    this.remainingMs = this.dwellMs;
    this.deadline = null;
    this.callback = null;
    this.generation++;
  }

  remaining(key: string): number | null {
    if (this.key !== key) return null;
    return this.deadline === null ? this.remainingMs : this.computeRemaining(this.now());
  }

  start(key: string, onElapsed: () => void): void {
    if (this.key !== key) this.reset(key);
    this.callback = onElapsed;
    if (this.timer !== null) return;

    const generation = ++this.generation;
    const currentNow = this.now();
    this.deadline = (Number.isFinite(currentNow) ? currentNow : 0) + this.remainingMs;
    this.timer = setTimeout(() => {
      if (this.key !== key || this.generation !== generation) return;
      const invoke = this.callback;
      this.timer = null;
      this.deadline = null;
      this.callback = null;
      this.remainingMs = this.dwellMs;
      invoke?.();
    }, this.remainingMs);
  }

  pause(): void {
    if (this.deadline !== null) {
      this.remainingMs = this.computeRemaining(this.now());
    }
    this.clearTimer();
    this.deadline = null;
    this.callback = null;
    this.generation++;
  }

  dispose(): void {
    this.reset(null);
  }

  private computeRemaining(currentNow: number): number {
    if (this.deadline === null || !Number.isFinite(currentNow)) return this.remainingMs;
    return Math.min(this.dwellMs, Math.max(0, this.deadline - currentNow));
  }

  private clearTimer(): void {
    if (this.timer !== null) clearTimeout(this.timer);
    this.timer = null;
  }
}
