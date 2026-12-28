import type { NextFunction, Request, Response } from 'express';

/** Only the API sets this header, overwriting whatever a client sent. Better Auth reads the address from it. */
export const CLIENT_IP_HEADER = 'x-filesvault-client-ip';

export const MAX_BODY_BYTES = 100 * 1024;

/**
 * Runs before Better Auth, which reads request bodies itself and has no size limit of its own.
 * `request.ip` follows Express's "trust proxy" setting, so a forged X-Forwarded-For entry is ignored.
 */
export function guardAuthRequest(request: Request, response: Response, next: NextFunction): void {
  request.headers[CLIENT_IP_HEADER] = request.ip ?? '';
  // Browsers always state the length of a JSON body. A body without one could be any size.
  if (request.headers['transfer-encoding'] !== undefined) {
    response.status(411).json({ code: 'LENGTH_REQUIRED', message: 'Send the request length.' });
    return;
  }
  if (Number(request.headers['content-length'] ?? 0) > MAX_BODY_BYTES) {
    response.status(413).json({ code: 'PAYLOAD_TOO_LARGE', message: 'That request is too large.' });
    return;
  }
  next();
}
