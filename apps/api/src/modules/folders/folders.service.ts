import { ConflictException, Injectable, NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import {
  FOLDER_POSITION_STEP,
  folderNameKey,
  MAX_FOLDER_DEPTH,
  MAX_FOLDERS_PER_USER,
  objectIdSchema,
  uniqueFolderName,
  type CreateFolderInput,
  type FolderCategory,
  type FolderDto,
  type TrashedFolderDto,
} from '@filesvault/shared';
import mongoose, { type ClientSession, type Connection, type Model, type Types } from 'mongoose';

// mongoose is a CommonJS package: its classes are read from the default import so Node's ESM loader finds them.
const { ObjectId } = mongoose.Types;
import { FolderTree } from '../../database/folder-tree.schema.js';
import { Folder } from '../../database/folder.schema.js';

/** A plain record from `.lean()`, not a class instance. */
type FolderRecord = Pick<Folder, keyof Folder>;

const NOT_FOUND = 'Folder not found';
const NAME_TAKEN = 'A folder with this name already exists here.';

/**
 * Called inside the same transaction, so the documents module can change its records together with
 * the folders: both are saved, or neither is.
 */
export type WithDocuments<T> = (change: T, session: ClientSession) => Promise<void>;

export interface MovedFolders {
  folderIds: string[];
  category: FolderCategory;
  /** True when documents inside must drop the detail fields that the new category does not use. */
  categoryChanged: boolean;
}

export interface RestoredFolders {
  /** Everything deleted together with the folder. Their documents come back too. */
  folderIds: string[];
  /** Parents brought back only to hold the folder. Their documents stay in trash, one by one. */
  parentIds: string[];
}

/**
 * The folder tree of one owner. Every method takes the owner from the session, never from the request,
 * and every query includes it, so another person's folder is simply "not found".
 */
@Injectable()
export class FoldersService {
  constructor(
    @InjectModel(Folder.name) private readonly folders: Model<Folder>,
    @InjectModel(FolderTree.name) private readonly trees: Model<FolderTree>,
    @InjectConnection() private readonly connection: Connection,
  ) {}

  /** Every live folder in display order. The client nests them by `parentId`. */
  async list(ownerId: string): Promise<FolderDto[]> {
    const found = await this.folders
      .find({ ownerId: toId(ownerId), deletedAt: null })
      .sort({ position: 1, _id: 1 })
      .lean<FolderRecord[]>();
    return found.map(toDto);
  }

  /** Folders the person deleted, newest first. A subfolder that went with its parent is listed under it, not on its own. */
  async listTrash(ownerId: string): Promise<TrashedFolderDto[]> {
    const gone = await this.folders
      .find({ ownerId: toId(ownerId), deletedAt: { $ne: null } })
      .sort({ deletedAt: -1, _id: -1 })
      .lean<FolderRecord[]>();
    const parentIds = [...new Set(gone.filter((f) => f.trashedWith?.equals(f._id) && f.parentId).map((f) => String(f.parentId)))].map((id) => new ObjectId(id));
    const parents = await this.folders.find({ ownerId: toId(ownerId), _id: { $in: parentIds } }, { name: 1 }).lean<Pick<Folder, '_id' | 'name'>[]>();
    const nameOf = new Map(parents.map((p) => [p._id.toString(), p.name]));
    return gone
      .filter((f) => f.trashedWith?.equals(f._id))
      .map((f) => {
        const batch = gone.filter((x) => x.trashedWith?.equals(f._id));
        return {
          id: f._id.toString(),
          name: f.name,
          category: f.category,
          parentName: f.parentId ? (nameOf.get(f.parentId.toString()) ?? null) : null,
          trashedAt: (f.deletedAt ?? f.updatedAt).toISOString(),
          subfolderCount: batch.length - 1,
          batchIds: [f, ...batch.filter((x) => !x._id.equals(f._id))].map((x) => x._id.toString()),
        };
      });
  }

  async create(ownerId: string, input: CreateFolderInput): Promise<FolderDto> {
    const owner = toId(ownerId);
    return this.changeTree(owner, async (session) => {
      const parent = input.parentId === null ? null : await this.findLive(owner, input.parentId, session);
      if (parent && parent.ancestorIds.length + 2 > MAX_FOLDER_DEPTH) throw tooDeep();
      if ((await this.folders.countDocuments({ ownerId: owner }).session(session)) >= MAX_FOLDERS_PER_USER) {
        throw new UnprocessableEntityException(`You can have up to ${String(MAX_FOLDERS_PER_USER)} folders, counting those in trash.`);
      }
      const parentId = parent?._id ?? null;
      await this.assertNameFree(owner, parentId, input.name, session);
      const [created] = await this.folders.create(
        [
          {
            ownerId: owner,
            parentId,
            ancestorIds: parent ? [...parent.ancestorIds, parent._id] : [],
            name: input.name,
            nameKey: folderNameKey(input.name),
            category: parent?.category ?? input.category,
            position: await this.lastPosition(owner, parentId, session),
          },
        ],
        { session },
      );
      return toDto(created);
    });
  }

  async rename(ownerId: string, id: string, name: string): Promise<FolderDto> {
    const owner = toId(ownerId);
    return this.changeTree(owner, async (session) => {
      const folder = await this.findLive(owner, id, session);
      await this.assertNameFree(owner, folder.parentId, name, session, folder._id);
      await this.folders.updateOne({ _id: folder._id, ownerId: owner }, { $set: { name, nameKey: folderNameKey(name) } }, { session });
      return toDto({ ...folder, name });
    });
  }

  /** Moves a folder with everything under it, to the end of the target. */
  async move(ownerId: string, id: string, parentId: string | null, withDocuments?: WithDocuments<MovedFolders>): Promise<FolderDto> {
    const owner = toId(ownerId);
    return this.changeTree(owner, async (session) => {
      const folder = await this.findLive(owner, id, session);
      const target = parentId === null ? null : await this.findLive(owner, parentId, session);
      const targetId = target?._id ?? null;
      if (sameId(folder.parentId, targetId)) return toDto(folder);
      if (target && (target._id.equals(folder._id) || target.ancestorIds.some((a) => a.equals(folder._id)))) {
        throw new UnprocessableEntityException('A folder cannot be moved into itself or one of its subfolders.');
      }

      // Folders already in trash move along: they still belong under this folder if restored later.
      const below = await this.folders.find({ ownerId: owner, ancestorIds: folder._id }).session(session).lean<FolderRecord[]>();
      const oldLevel = folder.ancestorIds.length;
      const ancestorIds = target ? [...target.ancestorIds, target._id] : [];
      const deepest = Math.max(oldLevel, ...below.map((f) => f.ancestorIds.length)) - oldLevel;
      if (ancestorIds.length + 1 + deepest > MAX_FOLDER_DEPTH) throw tooDeep();
      await this.assertNameFree(owner, targetId, folder.name, session);

      const category = target?.category ?? folder.category;
      const moved = { parentId: targetId, ancestorIds, category, position: await this.lastPosition(owner, targetId, session) };
      await this.folders.bulkWrite(
        [
          { updateOne: { filter: { _id: folder._id, ownerId: owner }, update: { $set: moved } } },
          ...below.map((f) => ({
            updateOne: {
              filter: { _id: f._id, ownerId: owner },
              update: { $set: { ancestorIds: [...ancestorIds, ...f.ancestorIds.slice(oldLevel)], category } },
            },
          })),
        ],
        { session },
      );
      await withDocuments?.({ folderIds: [folder, ...below].map((f) => f._id.toString()), category, categoryChanged: category !== folder.category }, session);
      return toDto({ ...folder, ...moved });
    });
  }

  /** Moves a folder and everything live under it to trash, as one unit. */
  async trash(ownerId: string, id: string, withDocuments?: WithDocuments<{ folderIds: string[] }>): Promise<void> {
    const owner = toId(ownerId);
    await this.changeTree(owner, async (session) => {
      const folder = await this.findLive(owner, id, session);
      const branch = await this.folders
        .find({ ownerId: owner, deletedAt: null, $or: [{ _id: folder._id }, { ancestorIds: folder._id }] }, { _id: 1 })
        .session(session)
        .lean<Pick<Folder, '_id'>[]>();
      const ids = branch.map((f) => f._id);
      await this.folders.updateMany({ _id: { $in: ids }, ownerId: owner }, { $set: { deletedAt: new Date(), trashedWith: folder._id } }, { session });
      await withDocuments?.({ folderIds: ids.map(String) }, session);
    });
  }

  /**
   * Brings back a deleted folder with the same structure, empty subfolders included. If a parent is in
   * trash as well, the parent comes back too, but only as a folder: the rest of it stays in trash.
   */
  async restore(ownerId: string, id: string, withDocuments?: WithDocuments<RestoredFolders>): Promise<FolderDto> {
    const owner = toId(ownerId);
    return this.changeTree(owner, async (session) => {
      const folderId = toId(id);
      const folder = await this.folders.findOne({ _id: folderId, ownerId: owner, trashedWith: folderId }).session(session).lean<FolderRecord>();
      if (!folder) throw new NotFoundException(NOT_FOUND);
      const batch = await this.folders.find({ ownerId: owner, trashedWith: folderId }).session(session).lean<FolderRecord[]>();
      const parents = await this.folders
        .find({ _id: { $in: folder.ancestorIds }, ownerId: owner, deletedAt: { $ne: null } })
        .session(session)
        .lean<FolderRecord[]>();

      await this.splitBatches(owner, parents, session);
      // Parents first, so each name is checked against siblings that are already back.
      const ordered = [...parents, ...batch].sort((a, b) => a.ancestorIds.length - b.ancestorIds.length || a.position - b.position);
      let restored = folder;
      for (const f of ordered) {
        const siblings = await this.folders
          .find({ ownerId: owner, parentId: f.parentId, deletedAt: null }, { nameKey: 1 })
          .session(session)
          .lean<Pick<Folder, 'nameKey'>[]>();
        const name = uniqueFolderName(f.name, new Set(siblings.map((s) => s.nameKey)));
        await this.folders.updateOne(
          { _id: f._id, ownerId: owner },
          { $set: { name, nameKey: folderNameKey(name), deletedAt: null, trashedWith: null } },
          { session },
        );
        if (f._id.equals(folder._id)) restored = { ...folder, name };
      }
      await withDocuments?.({ folderIds: batch.map((f) => f._id.toString()), parentIds: parents.map((f) => f._id.toString()) }, session);
      return toDto(restored);
    });
  }

  /** Deletes a folder that is in trash, for good, with everything under it. */
  async purge(ownerId: string, id: string, withDocuments?: WithDocuments<{ folderIds: string[] }>): Promise<void> {
    const owner = toId(ownerId);
    await this.changeTree(owner, async (session) => {
      const folderId = toId(id);
      const branch = await this.folders
        .find({ ownerId: owner, deletedAt: { $ne: null }, $or: [{ _id: folderId, trashedWith: folderId }, { ancestorIds: folderId }] }, { _id: 1 })
        .session(session)
        .lean<Pick<Folder, '_id'>[]>();
      if (!branch.some((f) => f._id.equals(folderId))) throw new NotFoundException(NOT_FOUND);
      const ids = branch.map((f) => f._id);
      await withDocuments?.({ folderIds: ids.map(String) }, session);
      await this.folders.deleteMany({ _id: { $in: ids }, ownerId: owner }, { session });
    });
  }

  /** Deletes everything this person has in the folder collections. Used when they delete their account. */
  async eraseAll(ownerId: string): Promise<void> {
    const owner = toId(ownerId);
    await this.folders.deleteMany({ ownerId: owner });
    await this.trees.deleteMany({ ownerId: owner });
  }

  /**
   * A parent that leaves trash alone leaves the rest of its batch behind. Those folders become batches of
   * their own, so each can still be restored.
   */
  private async splitBatches(owner: Types.ObjectId, leaving: FolderRecord[], session: ClientSession): Promise<void> {
    const leavingIds = new Set(leaving.map((f) => f._id.toString()));
    const batchIds = leaving.flatMap((f) => (f.trashedWith ? [f.trashedWith] : []));
    if (batchIds.length === 0) return;
    const members = await this.folders.find({ ownerId: owner, trashedWith: { $in: batchIds } }).session(session).lean<FolderRecord[]>();
    const staying = new Map(members.filter((f) => !leavingIds.has(f._id.toString())).map((f) => [f._id.toString(), f]));
    for (const f of staying.values()) {
      const top = f.ancestorIds.find((a) => staying.get(a.toString())?.trashedWith?.equals(f.trashedWith ?? '')) ?? f._id;
      await this.folders.updateOne({ _id: f._id, ownerId: owner }, { $set: { trashedWith: top } }, { session });
    }
  }

  private async findLive(owner: Types.ObjectId, id: string, session: ClientSession): Promise<FolderRecord> {
    const folder = await this.folders.findOne({ _id: toId(id), ownerId: owner, deletedAt: null }).session(session).lean<FolderRecord>();
    if (!folder) throw new NotFoundException(NOT_FOUND);
    return folder;
  }

  private async assertNameFree(owner: Types.ObjectId, parentId: Types.ObjectId | null, name: string, session: ClientSession, ignoreId?: Types.ObjectId): Promise<void> {
    const clash = await this.folders.findOne({ ownerId: owner, parentId, nameKey: folderNameKey(name), deletedAt: null }, { _id: 1 }).session(session).lean<Pick<Folder, '_id'>>();
    if (clash && !(ignoreId && clash._id.equals(ignoreId))) throw new ConflictException(NAME_TAKEN);
  }

  /** The position after the last sibling. Siblings in trash count, so a restored folder keeps its place. */
  private async lastPosition(owner: Types.ObjectId, parentId: Types.ObjectId | null, session: ClientSession): Promise<number> {
    const last = await this.folders.findOne({ ownerId: owner, parentId }, { position: 1 }).sort({ position: -1 }).session(session).lean<Pick<Folder, 'position'>>();
    return (last?.position ?? 0) + FOLDER_POSITION_STEP;
  }

  /** Runs one change to the tree in a transaction, one at a time per owner (see FolderTree). */
  private async changeTree<T>(owner: Types.ObjectId, work: (session: ClientSession) => Promise<T>): Promise<T> {
    await this.trees.updateOne({ ownerId: owner }, { $setOnInsert: { ownerId: owner } }, { upsert: true }).catch((err: unknown) => {
      if (!isDuplicateKey(err)) throw err; // another request created it first, which is fine
    });
    try {
      return await this.connection.transaction(async (session) => {
        await this.trees.updateOne({ ownerId: owner }, { $inc: { version: 1 } }, { session });
        return work(session);
      });
    } catch (err) {
      if (isDuplicateKey(err)) throw new ConflictException(NAME_TAKEN);
      throw err;
    }
  }
}

function toId(id: string): Types.ObjectId {
  // Anything that is not a well-formed id cannot match a folder. This also keeps query operators out.
  if (!objectIdSchema.safeParse(id).success) throw new NotFoundException(NOT_FOUND);
  return new ObjectId(id);
}

function toDto(f: Pick<Folder, '_id' | 'name' | 'category' | 'parentId' | 'position' | 'createdAt'>): FolderDto {
  return {
    id: f._id.toString(),
    name: f.name,
    category: f.category,
    parentId: f.parentId?.toString() ?? null,
    position: f.position,
    createdAt: f.createdAt.toISOString(),
  };
}

function sameId(a: Types.ObjectId | null, b: Types.ObjectId | null): boolean {
  return a === null || b === null ? a === b : a.equals(b);
}

function tooDeep(): UnprocessableEntityException {
  return new UnprocessableEntityException(`Folders can go ${String(MAX_FOLDER_DEPTH)} levels deep.`);
}

function isDuplicateKey(err: unknown): boolean {
  return typeof err === 'object' && err !== null && 'code' in err && err.code === 11000;
}
