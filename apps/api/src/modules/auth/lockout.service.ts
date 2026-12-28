import { Inject, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { createHmac } from 'node:crypto';
import type { Model } from 'mongoose';
import { LoginAttempt } from '../../database/login-attempt.schema.js';
import { AUTH_SECRET } from './auth.tokens.js';

export const LOCKOUT = {
  maxFailures: 5,
  /** Failures older than this are forgotten. */
  windowMs: 15 * 60_000,
  lockMs: 15 * 60_000,
} as const;

/**
 * Temporary lockout after repeated wrong passwords (OWASP Authentication Cheat Sheet). It is keyed by
 * email address, whether or not an account exists, so the behaviour is the same for everyone and reveals nothing.
 * The trade-off: someone can lock a known address for 15 minutes. Resetting the password still works meanwhile.
 */
@Injectable()
export class LockoutService {
  constructor(
    @InjectModel(LoginAttempt.name) private readonly attempts: Model<LoginAttempt>,
    @Inject(AUTH_SECRET) private readonly secret: string,
  ) {}

  private keyFor(email: string): string {
    return createHmac('sha256', this.secret).update(email.trim().toLowerCase()).digest('hex');
  }

  /** Milliseconds left on the lock, or 0 when sign-in is allowed. */
  async lockedForMs(email: string, now = new Date()): Promise<number> {
    const found = await this.attempts.findOne({ key: this.keyFor(email) }).lean();
    if (!found?.lockedUntil) return 0;
    return Math.max(0, found.lockedUntil.getTime() - now.getTime());
  }

  async recordFailure(email: string, now = new Date()): Promise<void> {
    const key = this.keyFor(email);
    const expiresAt = new Date(now.getTime() + LOCKOUT.windowMs + LOCKOUT.lockMs);
    const record = await this.attempts.findOneAndUpdate(
      { key },
      { $inc: { failures: 1 }, $set: { expiresAt }, $setOnInsert: { windowStartedAt: now } },
      { upsert: true, returnDocument: 'after' },
    );
    if (now.getTime() - record.windowStartedAt.getTime() > LOCKOUT.windowMs) {
      await this.attempts.updateOne({ key }, { $set: { failures: 1, windowStartedAt: now, lockedUntil: null } });
      return;
    }
    if (record.failures >= LOCKOUT.maxFailures) {
      await this.attempts.updateOne({ key }, { $set: { failures: 0, windowStartedAt: now, lockedUntil: new Date(now.getTime() + LOCKOUT.lockMs) } });
    }
  }

  async clear(email: string): Promise<void> {
    await this.attempts.deleteOne({ key: this.keyFor(email) });
  }
}
