import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';

/**
 * Failed sign-ins per email address, for the lockout. The key is a keyed hash of the address, so the
 * collection never holds email addresses, and addresses without an account are counted the same way
 * (otherwise the lockout would show which accounts exist).
 */
@Schema({ collection: 'loginAttempts', strict: true })
export class LoginAttempt {
  @Prop({ type: String, required: true })
  key: string;

  @Prop({ type: Number, required: true, default: 0 })
  failures: number;

  @Prop({ type: Date, required: true })
  windowStartedAt: Date;

  @Prop({ type: Date, default: null })
  lockedUntil: Date | null;

  /** The record deletes itself after this time. */
  @Prop({ type: Date, required: true })
  expiresAt: Date;
}

export const LoginAttemptSchema = SchemaFactory.createForClass(LoginAttempt);
LoginAttemptSchema.index({ key: 1 }, { unique: true, name: 'by_key' });
LoginAttemptSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0, name: 'ttl' });
