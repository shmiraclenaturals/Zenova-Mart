export interface RateLimitCheckResult {
  allowed: boolean;
  retryAfterSec: number;
  remaining: number;
  reason?: string;
}

export interface MathChallenge {
  a: number;
  b: number;
  answer: number;
  prompt: string;
}

const MEMORY_BUCKETS = new Map<string, number[]>();
const STORAGE_PREFIX = 'zenova_rl_v1_';

function readBucketTimestamps(actionKey: string, windowMs: number, now: number): number[] {
  const cutoff = now - windowMs;
  const mem = MEMORY_BUCKETS.get(actionKey) || [];
  let stored: number[] = [];
  try {
    const raw = localStorage.getItem(`${STORAGE_PREFIX}${actionKey}`);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        stored = parsed.filter((n): n is number => typeof n === 'number' && Number.isFinite(n));
      }
    }
  } catch {
    // ignore storage errors
  }
  const merged = Array.from(new Set([...mem, ...stored]))
    .filter((ts) => ts > cutoff && ts <= now + 5000)
    .sort((a, b) => a - b);
  MEMORY_BUCKETS.set(actionKey, merged);
  return merged;
}

function writeBucketTimestamps(actionKey: string, timestamps: number[]): void {
  MEMORY_BUCKETS.set(actionKey, timestamps);
  try {
    localStorage.setItem(`${STORAGE_PREFIX}${actionKey}`, JSON.stringify(timestamps));
  } catch {
    // ignore storage quota errors
  }
}

export function checkClientRateLimit(
  actionKey: string,
  maxRequests: number,
  windowMs: number,
  minCooldownMs = 10_000
): RateLimitCheckResult {
  const now = Date.now();
  const timestamps = readBucketTimestamps(actionKey, windowMs, now);
  const lastTs = timestamps.length > 0 ? timestamps[timestamps.length - 1] : 0;

  if (lastTs > 0 && now - lastTs < minCooldownMs) {
    const waitSec = Math.max(1, Math.ceil((minCooldownMs - (now - lastTs)) / 1000));
    return {
      allowed: false,
      retryAfterSec: waitSec,
      remaining: Math.max(0, maxRequests - timestamps.length),
      reason: `Please wait ${waitSec} seconds before submitting again.`,
    };
  }

  if (timestamps.length >= maxRequests) {
    const oldest = timestamps[0];
    const waitSec = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
    return {
      allowed: false,
      retryAfterSec: waitSec,
      remaining: 0,
      reason: `Too many requests in a short time. Please try again in ${waitSec} seconds.`,
    };
  }

  return {
    allowed: true,
    retryAfterSec: 0,
    remaining: Math.max(0, maxRequests - timestamps.length),
  };
}

export function recordClientSubmission(actionKey: string, windowMs = 10 * 60_000): void {
  const now = Date.now();
  const existing = readBucketTimestamps(actionKey, windowMs, now);
  const updated = [...existing, now].slice(-20);
  writeBucketTimestamps(actionKey, updated);
}

export function createMathChallenge(): MathChallenge {
  const a = Math.floor(Math.random() * 8) + 2; // 2..9
  const b = Math.floor(Math.random() * 7) + 1; // 1..7
  return {
    a,
    b,
    answer: a + b,
    prompt: `${a} + ${b} = ?`,
  };
}

export function isValidPhoneInput(raw: string): boolean {
  const trimmed = raw.trim();
  if (trimmed.length < 7 || trimmed.length > 20) return false;
  const digits = trimmed.replace(/\D/g, '');
  return digits.length >= 7 && digits.length <= 16;
}
