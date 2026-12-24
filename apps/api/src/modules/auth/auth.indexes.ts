import type { Db } from 'mongodb';

/**
 * Better Auth does not create indexes in MongoDB. Without them, lookups scan the collection and nothing
 * stops two accounts sharing an email address. Safe to run on every start: existing indexes are left alone.
 */
export async function ensureAuthIndexes(db: Db): Promise<void> {
  await Promise.all([
    db.collection('user').createIndex({ email: 1 }, { unique: true, name: 'email_unique' }, {}),
    db.collection('session').createIndex({ token: 1 }, { unique: true, name: 'token_unique' }, {}),
    db.collection('session').createIndex({ userId: 1 }, { name: 'by_user' }, {}),
    db.collection('session').createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0, name: 'ttl' }, {}),
    db.collection('account').createIndex({ userId: 1 }, { name: 'by_user' }, {}),
    db.collection('account').createIndex({ providerId: 1, accountId: 1 }, { name: 'by_provider' }, {}),
    db.collection('verification').createIndex({ identifier: 1 }, { name: 'by_identifier' }, {}),
    db.collection('verification').createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0, name: 'ttl' }, {}),
    db.collection('twoFactor').createIndex({ userId: 1 }, { name: 'by_user' }, {}),
    db.collection('rateLimit').createIndex({ key: 1 }, { name: 'by_key' }, {}),
  ]);
}
