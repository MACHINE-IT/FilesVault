import { MongoMemoryReplSet } from 'mongodb-memory-server-core';

/**
 * A real MongoDB for tests, in memory. It is a replica set because transactions need one (Atlas is one too).
 * The first run downloads MongoDB. Set MONGOMS_SYSTEM_BINARY to use a copy you already have.
 */
export function startMongo(): Promise<MongoMemoryReplSet> {
  return MongoMemoryReplSet.create({ replSet: { count: 1, storageEngine: 'wiredTiger' } });
}
