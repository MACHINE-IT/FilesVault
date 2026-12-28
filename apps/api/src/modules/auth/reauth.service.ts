import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { Model } from 'mongoose';
import { ReauthStamp } from '../../database/reauth-stamp.schema.js';

/** How long a password check counts. The web app uses the same five minutes for its own prompt. */
export const REAUTH_MS = 5 * 60_000;

@Injectable()
export class ReauthService {
  constructor(@InjectModel(ReauthStamp.name) private readonly stamps: Model<ReauthStamp>) {}

  async stamp(sessionId: string, now = new Date()): Promise<void> {
    await this.stamps.updateOne({ sessionId }, { $set: { expiresAt: new Date(now.getTime() + REAUTH_MS) } }, { upsert: true });
  }

  async isFresh(sessionId: string, now = new Date()): Promise<boolean> {
    return (await this.stamps.exists({ sessionId, expiresAt: { $gt: now } })) !== null;
  }

  async forget(sessionId: string): Promise<void> {
    await this.stamps.deleteOne({ sessionId });
  }
}
