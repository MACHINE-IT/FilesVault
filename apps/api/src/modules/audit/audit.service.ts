import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Types, type Model } from 'mongoose';
import { AuditLog, type AuditAction } from '../../database/audit-log.schema.js';

export interface AuditEntry {
  action: AuditAction;
  userId?: string | null;
  targetId?: string | null;
  ip?: string | null;
  userAgent?: string | null;
}

/** A browser can send any length of user agent. */
const MAX_USER_AGENT = 512;

@Injectable()
export class AuditService {
  private readonly logger = new Logger(AuditService.name);

  constructor(@InjectModel(AuditLog.name) private readonly logs: Model<AuditLog>) {}

  /** Never throws: a failed write must not undo or hide what the person just did. */
  async record(entry: AuditEntry): Promise<void> {
    try {
      await this.logs.create({
        action: entry.action,
        userId: entry.userId ? new Types.ObjectId(entry.userId) : null,
        targetId: entry.targetId ?? null,
        ip: entry.ip ?? null,
        userAgent: entry.userAgent?.slice(0, MAX_USER_AGENT) ?? null,
        createdAt: new Date(),
      });
    } catch {
      this.logger.error(`Could not write an audit entry: ${entry.action}`);
    }
  }
}
