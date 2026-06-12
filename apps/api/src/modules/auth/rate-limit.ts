import type { FastifyRequest } from 'fastify';

type RateLimitOptions = {
  maxAttempts: number;
  windowMs: number;
};

type RateLimitEntry = {
  count: number;
  resetAt: number;
};

type RateLimitResult = {
  allowed: boolean;
  retryAfterSeconds?: number;
};

export class InMemoryRateLimiter {
  private readonly buckets = new Map<string, RateLimitEntry>();

  constructor(private readonly options: RateLimitOptions) {}

  consume(key: string): RateLimitResult {
    const now = Date.now();
    const current = this.buckets.get(key);

    if (!current || current.resetAt <= now) {
      this.buckets.set(key, {
        count: 1,
        resetAt: now + this.options.windowMs,
      });
      return {
        allowed: true,
      };
    }

    if (current.count >= this.options.maxAttempts) {
      return {
        allowed: false,
        retryAfterSeconds: Math.ceil((current.resetAt - now) / 1000),
      };
    }

    current.count += 1;
    return {
      allowed: true,
    };
  }
}

export function createRateLimitKey(request: FastifyRequest, scope: string, identifier?: string): string {
  const normalizedIdentifier = identifier?.trim().toLowerCase() || 'anonymous';
  return `${scope}:${request.ip}:${normalizedIdentifier}`;
}
