'use client';

import { createAuthClient } from 'better-auth/react';
import { twoFactorClient } from 'better-auth/client/plugins';
import { sealingFetch } from './seal';

/**
 * Talks to Better Auth at /api/auth on this same origin (Next forwards it to the API), so the session
 * cookie is first-party and httpOnly: nothing here can read it.
 */
export const authClient = createAuthClient({
  plugins: [twoFactorClient()],
  // Passwords leave the browser encrypted, on every auth route.
  fetchOptions: { customFetchImpl: sealingFetch },
});
