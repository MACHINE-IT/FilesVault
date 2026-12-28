import { getConnectionToken, MongooseModule } from '@nestjs/mongoose';
import { Test, type TestingModule } from '@nestjs/testing';
import { FOLDER_POSITION_STEP, MAX_FOLDER_DEPTH, MAX_FOLDERS_PER_USER } from '@filesvault/shared';
import type { MongoMemoryReplSet } from 'mongodb-memory-server-core';
import { type Connection, Types } from 'mongoose';
import { FoldersModule } from '../src/modules/folders/folders.module.js';
import { FoldersService, type MovedFolders, type RestoredFolders } from '../src/modules/folders/folders.service.js';
import { startMongo } from './mongo.js';

describe('Folder tree (real MongoDB)', () => {
  let mongo: MongoMemoryReplSet;
  let app: TestingModule;
  let folders: FoldersService;
  let db: Connection;
  let me: string;
  const other = new Types.ObjectId().toString();

  beforeAll(async () => {
    mongo = await startMongo();
    app = await Test.createTestingModule({ imports: [MongooseModule.forRoot(mongo.getUri('test')), FoldersModule] }).compile();
    await app.init();
    folders = app.get(FoldersService);
    db = app.get<Connection>(getConnectionToken());
    await Promise.all(Object.values(db.models).map((m) => m.init())); // wait for the indexes
  }, 180_000);

  afterAll(async () => {
    await app.close();
    await mongo.stop();
  });

  beforeEach(() => {
    me = new Types.ObjectId().toString(); // a fresh owner, so tests cannot affect each other
  });

  const add = (name: string, parentId: string | null = null) => folders.create(me, { name, parentId, category: 'vehicle' });
  const record = (id: string) => db.collection<{ ancestorIds: Types.ObjectId[]; category: string }>('folders').findOne({ _id: new Types.ObjectId(id) });
  /** "Vehicles > Car > Insurance" for every live folder, in display order. */
  async function tree(): Promise<string[]> {
    const all = await folders.list(me);
    const walk = (parentId: string | null, path: string): string[] =>
      all.filter((f) => f.parentId === parentId).flatMap((f) => [path + f.name, ...walk(f.id, `${path}${f.name} > `)]);
    return walk(null, '');
  }
  /** L1 > L2 > L3 and so on. */
  async function chain(length: number): Promise<string[]> {
    const ids: string[] = [];
    for (let i = 1; i <= length; i += 1) ids.push((await add(`L${String(i)}`, ids.at(-1) ?? null)).id);
    return ids;
  }

  it('keeps folders in the order they were added, whatever their names', async () => {
    const v = await add('Vehicles');
    await add('Zebra', v.id);
    await add('Apple', v.id);
    const a = await add('Mango', v.id);
    await add('Inside', a.id);
    expect(await tree()).toEqual(['Vehicles', 'Vehicles > Zebra', 'Vehicles > Apple', 'Vehicles > Mango', 'Vehicles > Mango > Inside']);
    expect((await folders.list(me)).filter((f) => f.parentId === v.id).map((f) => f.position)).toEqual([1, 2, 3].map((n) => n * FOLDER_POSITION_STEP));
  });

  it('stores the path from the top, and gives a subfolder the category of its parent', async () => {
    const [a, b, c] = await chain(3);
    const saved = await record(c);
    expect(saved?.ancestorIds.map(String)).toEqual([a, b]);
    const child = await folders.create(me, { name: 'Other', parentId: a, category: 'medical' });
    expect(child.category).toBe('vehicle');
  });

  it('refuses a level past the limit, and the same name twice in one place', async () => {
    const ids = await chain(MAX_FOLDER_DEPTH);
    await expect(add('Too deep', ids.at(-1))).rejects.toMatchObject({ status: 422 });
    await expect(add('l1')).rejects.toMatchObject({ status: 409 });
    await expect(add('L1', ids[0])).resolves.toMatchObject({ name: 'L1' }); // fine in another place
  });

  it('refuses more folders than the limit', async () => {
    const first = await add('First');
    const template = await record(first.id);
    await db.collection('folders').insertMany(
      Array.from({ length: MAX_FOLDERS_PER_USER - 1 }, (_, i) => ({ ...template, _id: new Types.ObjectId(), name: `f${String(i)}`, nameKey: `f${String(i)}` })),
    );
    await expect(add('One more')).rejects.toMatchObject({ status: 422 });
  });

  it("treats another person's folder as missing, for every action", async () => {
    const mine = await add('Private');
    const sub = await add('Sub', mine.id);
    const notFound = { status: 404 };
    expect(await folders.list(other)).toEqual([]);
    await expect(folders.create(other, { name: 'X', parentId: mine.id, category: 'custom' })).rejects.toMatchObject(notFound);
    await expect(folders.rename(other, mine.id, 'X')).rejects.toMatchObject(notFound);
    await expect(folders.move(other, sub.id, null)).rejects.toMatchObject(notFound);
    await expect(folders.trash(other, mine.id)).rejects.toMatchObject(notFound);
    const theirs = await folders.create(other, { name: `T${me}`, parentId: null, category: 'custom' });
    await expect(folders.move(me, sub.id, theirs.id)).rejects.toMatchObject(notFound);
    await folders.trash(me, mine.id);
    await expect(folders.restore(other, mine.id)).rejects.toMatchObject(notFound);
    await expect(folders.purge(other, mine.id)).rejects.toMatchObject(notFound);
    await folders.restore(me, mine.id);
    expect(await tree()).toEqual(['Private', 'Private > Sub']);
  });

  it('treats a malformed id or a query operator as missing', async () => {
    await add('A');
    for (const bad of ['', 'nope', { $ne: null } as unknown as string]) {
      await expect(folders.rename(me, bad, 'X')).rejects.toMatchObject({ status: 404 });
    }
  });

  it('renames, allowing a change of case but not a name that is taken', async () => {
    const a = await add('Car');
    await add('Bike');
    await folders.rename(me, a.id, 'CAR');
    await expect(folders.rename(me, a.id, 'bike')).rejects.toMatchObject({ status: 409 });
    expect(await tree()).toEqual(['CAR', 'Bike']);
  });

  it('moves a whole branch to the end of the target and updates every path under it', async () => {
    const [a, b, c] = await chain(3);
    const target = await folders.create(me, { name: 'Medical', parentId: null, category: 'medical' });
    await add('Existing', target.id);
    let seen: MovedFolders | undefined;
    await folders.move(me, b, target.id, (change) => {
      seen = change;
      return Promise.resolve();
    });
    expect(await tree()).toEqual(['L1', 'Medical', 'Medical > Existing', 'Medical > L2', 'Medical > L2 > L3']);
    expect((await record(c))?.ancestorIds.map(String)).toEqual([target.id, b]);
    expect((await record(c))?.category).toBe('medical');
    expect(seen).toEqual({ folderIds: [b, c], category: 'medical', categoryChanged: true });
    await folders.move(me, b, null);
    expect((await record(c))?.ancestorIds.map(String)).toEqual([b]);
    expect(await tree()).toContain('L2 > L3');
    expect(a).toBeDefined();
  });

  it('refuses a move into itself, into its own branch, past the depth limit or onto a taken name', async () => {
    const ids = await chain(MAX_FOLDER_DEPTH - 1);
    const [a = '', b = ''] = ids;
    await expect(folders.move(me, a, a)).rejects.toMatchObject({ status: 422 });
    await expect(folders.move(me, a, ids[4])).rejects.toMatchObject({ status: 422 });
    const two = await add('Two');
    const under = await add('Under', two.id);
    await add('Deep', under.id);
    await expect(folders.move(me, two.id, ids.at(-1) ?? '')).rejects.toMatchObject({ status: 422 });
    await add('L2');
    await expect(folders.move(me, b, null)).rejects.toMatchObject({ status: 409 });
  });

  it('cannot be tricked into a loop by two moves at the same time', async () => {
    for (let i = 0; i < 5; i += 1) {
      const a = await add(`A${String(i)}`);
      const b = await add(`B${String(i)}`);
      const results = await Promise.allSettled([folders.move(me, a.id, b.id), folders.move(me, b.id, a.id)]);
      expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    }
    expect(await tree()).toHaveLength(10); // every folder is still reachable from the top
  });

  it('gives folders created at the same time different places, and lets only one take a name', async () => {
    const results = await Promise.allSettled([...Array.from({ length: 6 }, (_, i) => add(`P${String(i)}`)), add('Same'), add('same')]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(7);
    const positions = (await folders.list(me)).map((f) => f.position);
    expect(new Set(positions).size).toBe(7);
  });

  it('the database itself refuses a duplicate live name, but not one in trash', async () => {
    const a = await add('Dup');
    const saved = await record(a.id);
    const copy = () => ({ ...saved, _id: new Types.ObjectId() });
    await expect(db.collection('folders').insertOne(copy())).rejects.toMatchObject({ code: 11000 });
    await folders.trash(me, a.id);
    await expect(db.collection('folders').insertOne(copy())).resolves.toBeDefined();
  });

  it('restores a deleted folder with the same structure and order, empty subfolders included', async () => {
    const v = await add('V');
    await add('Before');
    const car = await add('Car', v.id);
    await add('Empty', car.id);
    await add('Bike', v.id);
    const before = await tree();
    await folders.trash(me, v.id);
    expect(await tree()).toEqual(['Before']);
    let seen: RestoredFolders | undefined;
    await folders.restore(me, v.id, (change) => {
      seen = change;
      return Promise.resolve();
    });
    expect(await tree()).toEqual(before);
    expect(seen?.folderIds).toHaveLength(4);
    expect(seen?.parentIds).toEqual([]);
  });

  it('keeps a subfolder deleted earlier in trash when its parent is restored', async () => {
    const v = await add('V');
    const old = await add('Old', v.id);
    await add('Kept', v.id);
    await folders.trash(me, old.id);
    await folders.trash(me, v.id);
    await folders.restore(me, v.id);
    expect(await tree()).toEqual(['V', 'V > Kept']);
    await folders.restore(me, old.id);
    expect(await tree()).toEqual(['V', 'V > Old', 'V > Kept']);
  });

  it('brings back a deleted parent to hold a restored folder, and leaves the rest restorable', async () => {
    const v = await add('V');
    const old = await add('Old', v.id);
    const rest = await add('Rest', v.id);
    await add('Deep', rest.id);
    await folders.trash(me, old.id);
    await folders.trash(me, v.id);
    let seen: RestoredFolders | undefined;
    await folders.restore(me, old.id, (change) => {
      seen = change;
      return Promise.resolve();
    });
    expect(seen).toEqual({ folderIds: [old.id], parentIds: [v.id] });
    expect(await tree()).toEqual(['V', 'V > Old']);
    await folders.restore(me, rest.id);
    expect(await tree()).toEqual(['V', 'V > Old', 'V > Rest', 'V > Rest > Deep']);
  });

  it('adds a number when the name was taken while the folder was in trash', async () => {
    const a = await add('Scans');
    await folders.trash(me, a.id);
    await add('scans');
    expect((await folders.restore(me, a.id)).name).toBe('Scans (2)');
  });

  it('deletes for good only from trash, with everything under it', async () => {
    const v = await add('V');
    const old = await add('Old', v.id);
    await add('Sub', v.id);
    await expect(folders.purge(me, v.id)).rejects.toMatchObject({ status: 404 });
    await folders.trash(me, old.id);
    await folders.trash(me, v.id);
    await folders.purge(me, v.id);
    expect(await db.collection('folders').countDocuments({ ownerId: new Types.ObjectId(me) })).toBe(0);
  });

  it('changes nothing when the documents step fails', async () => {
    const v = await add('V');
    await add('Sub', v.id);
    await expect(folders.trash(me, v.id, () => Promise.reject(new Error('documents failed')))).rejects.toThrow('documents failed');
    expect(await tree()).toEqual(['V', 'V > Sub']);
  });

  it('uses an index for the tree and for a branch', async () => {
    const v = await add('V');
    const plans = JSON.stringify([
      await db.collection('folders').find({ ownerId: new Types.ObjectId(me), deletedAt: null }).explain('queryPlanner'),
      await db.collection('folders').find({ ownerId: new Types.ObjectId(me), ancestorIds: new Types.ObjectId(v.id) }).explain('queryPlanner'),
    ]);
    expect(plans).toContain('tree_order');
    expect(plans).toContain('"indexName":"branch"');
  });
});
