import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { FOLDER_CATEGORIES, MAX_FOLDER_NAME_LENGTH, type FolderCategory } from '@filesvault/shared';
import { SchemaTypes, type Types } from 'mongoose';

/**
 * One record per folder. The tree is stored as `parentId` plus `ancestorIds`, never as nested children:
 * a nested array grows without limit and every small change would rewrite the whole branch.
 *
 * Queries this serves:
 *  - the whole tree of one owner, in display order   -> { ownerId, deletedAt, parentId, position }
 *  - a folder with everything under it, in one query -> { ownerId, ancestorIds }
 *  - what was deleted together, for trash            -> { ownerId, trashedWith }
 */
@Schema({ collection: 'folders', strict: true, timestamps: true })
export class Folder {
  _id: Types.ObjectId;

  @Prop({ type: SchemaTypes.ObjectId, required: true })
  ownerId: Types.ObjectId;

  /** Always null in Phase 1. Family sharing (Phase 2) fills it in. */
  @Prop({ type: SchemaTypes.ObjectId, default: null })
  familyId: Types.ObjectId | null;

  /** null for a top-level folder. */
  @Prop({ type: SchemaTypes.ObjectId, default: null })
  parentId: Types.ObjectId | null;

  /** From the top-level folder down to the parent. At most MAX_FOLDER_DEPTH - 1 entries. */
  @Prop({ type: [SchemaTypes.ObjectId], required: true })
  ancestorIds: Types.ObjectId[];

  @Prop({ type: String, required: true, maxlength: MAX_FOLDER_NAME_LENGTH })
  name: string;

  /** `folderNameKey(name)`: makes the unique index ignore upper and lower case. */
  @Prop({ type: String, required: true })
  nameKey: string;

  @Prop({ type: String, enum: FOLDER_CATEGORIES, required: true })
  category: FolderCategory;

  /** Order among siblings, lowest first. Ties fall back to `_id`, which is creation order. */
  @Prop({ type: Number, required: true })
  position: number;

  @Prop({ type: Date, default: null })
  deletedAt: Date | null;

  /** The folder whose deletion put this one in trash (itself for the folder the user deleted). */
  @Prop({ type: SchemaTypes.ObjectId, default: null })
  trashedWith: Types.ObjectId | null;

  createdAt: Date;
  updatedAt: Date;
}

export const FolderSchema = SchemaFactory.createForClass(Folder);

FolderSchema.index({ ownerId: 1, deletedAt: 1, parentId: 1, position: 1, _id: 1 }, { name: 'tree_order' });
FolderSchema.index({ ownerId: 1, ancestorIds: 1 }, { name: 'branch' });
FolderSchema.index({ ownerId: 1, trashedWith: 1 }, { name: 'trash_batch', partialFilterExpression: { trashedWith: { $type: 'objectId' } } });
// Two live folders with the same parent cannot share a name. Folders in trash do not count.
FolderSchema.index(
  { ownerId: 1, parentId: 1, nameKey: 1 },
  { name: 'unique_live_name', unique: true, partialFilterExpression: { deletedAt: { $type: 'null' } } },
);
