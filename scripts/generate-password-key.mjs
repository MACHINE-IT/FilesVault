// Makes the key pair that protects passwords in transit. Run:  node scripts/generate-password-key.mjs
// Put each line in the file named above it. The private key is a secret: never commit it or share it.
import { generateKeyPairSync } from 'node:crypto';

const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });

console.log('# apps/api/.env');
console.log(`PASSWORD_PRIVATE_KEY=${privateKey.export({ type: 'pkcs8', format: 'der' }).toString('base64')}`);
console.log('\n# apps/web/.env.local');
console.log(`PASSWORD_PUBLIC_KEY=${publicKey.export({ type: 'spki', format: 'der' }).toString('base64')}`);
