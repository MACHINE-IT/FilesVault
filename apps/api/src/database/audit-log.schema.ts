import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Types } from 'mongoose';

export const AUDIT_ACTIONS = ['login', 'failed_login', 'password_change', 'folder_delete', 'account_delete'] as const;
export type AuditAction = (typeof AUDIT_ACTIONS)[number];

/**
 * Append-only record of sensitive actions. Nothing in the app updates or deletes an entry.
 * It never holds passwords, tokens, names, email addresses or document details.
 */
@Schema({ collection: 'auditLogs', strict: true, versionKey: false })
export class AuditLog {
  /** null when nobody is known, for example a wrong password for an address with no account. */
  @Prop({ type: Types.ObjectId, default: null })
  userId: Types.ObjectId | null;

  @Prop({ type: String, required: true, enum: AUDIT_ACTIONS })
  action: AuditAction;

  /** The id of what was acted on, never its name. */
  @Prop({ type: String, default: null })
  targetId: string | null;

  @Prop({ type: String, default: null })
  ip: string | null;

  @Prop({ type: String, default: null })
  userAgent: string | null;

  @Prop({ type: Date, required: true })
  createdAt: Date;
}

export const AuditLogSchema = SchemaFactory.createForClass(AuditLog);
AuditLogSchema.index({ userId: 1, createdAt: -1 }, { name: 'by_user' });
