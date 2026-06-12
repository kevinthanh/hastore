import { createHash, randomBytes } from 'node:crypto';

export function createPasswordResetToken(): string {
  return randomBytes(32).toString('base64url');
}

export function hashPasswordResetToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export function createPasswordResetExpiry(minutes = 30): Date {
  return new Date(Date.now() + minutes * 60 * 1000);
}
