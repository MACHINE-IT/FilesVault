import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { SchemaTypes, type Types } from 'mongoose';

/**
 * One small record per owner, changed inside every transaction that changes the shape of the tree.
 * Two such transactions then conflict and run one after the other. Without it, moving A into B while
 * another tab moves B into A would pass both checks and leave a loop.
 */
@Schema({ collection: 'folderTrees', strict: true, timestamps: true })
export class FolderTree {
  @Prop({ type: SchemaTypes.ObjectId, required: true, unique: true })
  ownerId: Types.ObjectId;

  @Prop({ type: Number, default: 0 })
  version: number;
}

export const FolderTreeSchema = SchemaFactory.createForClass(FolderTree);
