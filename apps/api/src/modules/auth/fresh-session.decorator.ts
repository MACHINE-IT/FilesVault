import { SetMetadata } from '@nestjs/common';

export const REQUIRES_FRESH_KEY = 'requiresFreshSession';

/**
 * The route needs a password check from the last five minutes (POST /api/v1/me/verify-password).
 * The web app asks for the password, but this is what actually enforces it.
 */
export const FreshSession = () => SetMetadata(REQUIRES_FRESH_KEY, true);
