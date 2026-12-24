import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';

/** "This session confirmed its password a moment ago." Sensitive routes check it on the server. */
@Schema({ collection: 'reauthStamps', strict: true })
export class ReauthStamp {
  @Prop({ type: String, required: true })
  sessionId: string;

  @Prop({ type: Date, required: true })
  expiresAt: Date;
}

export const ReauthStampSchema = SchemaFactory.createForClass(ReauthStamp);
ReauthStampSchema.index({ sessionId: 1 }, { unique: true, name: 'by_session' });
ReauthStampSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0, name: 'ttl' });
