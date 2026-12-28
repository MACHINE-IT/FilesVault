import { hash, verify } from '@node-rs/argon2';

/**
 * Argon2id (the library's default algorithm) with the OWASP minimum: 19 MiB of memory, 2 passes, 1 lane.
 * Raise the memory if the host allows. Existing hashes keep working because each one stores its own settings.
 */
const OPTIONS = { memoryCost: 19_456, timeCost: 2, parallelism: 1 } as const;

export function hashPassword(password: string): Promise<string> {
  return hash(password, OPTIONS);
}

/** A malformed stored hash counts as "wrong password", never as a crash that reveals something. */
export async function verifyPassword(input: { hash: string; password: string }): Promise<boolean> {
  try {
    return await verify(input.hash, input.password);
  } catch {
    return false;
  }
}
