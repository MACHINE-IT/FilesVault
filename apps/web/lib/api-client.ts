import { ApiError } from '@/features/vault/api';
import { leaveTo } from '@/lib/navigate';
import { sealingFetch } from '@/lib/seal';

type Code = ConstructorParameters<typeof ApiError>[0];

interface ErrorBody {
  code?: string;
  message?: string;
}

const KNOWN: Record<string, Code> = {
  NOT_FOUND: 'NOT_FOUND',
  UNAUTHORIZED: 'UNAUTHENTICATED',
  WRONG_PASSWORD: 'WRONG_PASSWORD',
  REAUTH_REQUIRED: 'REAUTH_REQUIRED',
  TOO_MANY_REQUESTS: 'RATE_LIMITED',
  ACCOUNT_LOCKED: 'ACCOUNT_LOCKED',
  BAD_REQUEST: 'INVALID_INPUT',
  UNPROCESSABLE_ENTITY: 'INVALID_INPUT',
  CONFLICT: 'INVALID_INPUT',
};

/** Screens that are meant to be seen signed out: a 401 there is expected, not a reason to redirect. */
const AUTH_PAGES = ['/sign-up', '/verify-email', '/email-verified', '/forgot-password', '/reset-password', '/two-factor'];

/** Sends everyone to the sign-in page when the session has ended. One place, so every screen behaves the same. */
function sessionEnded(): void {
  if (typeof window !== 'undefined' && !window.location.pathname.startsWith('/login') && !AUTH_PAGES.some((page) => window.location.pathname.startsWith(page))) {
    leaveTo(`/login?next=${encodeURIComponent(window.location.pathname + window.location.search)}`);
  }
}

/**
 * Calls /api/v1 on this origin. The session is the cookie, so there is no token to handle.
 * Failures become ApiError with a message that is safe to show.
 */
export async function api<T>(path: string, init: { method?: 'GET' | 'POST' | 'PATCH' | 'DELETE'; body?: unknown } = {}): Promise<T> {
  let response: Response;
  try {
    response = await sealingFetch(`/api/v1${path}`, {
      method: init.method ?? 'GET',
      credentials: 'same-origin',
      headers: init.body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
    });
  } catch {
    throw new ApiError('NETWORK', 'Could not reach the server. Check your connection and try again.');
  }
  if (response.ok) return (response.status === 204 ? undefined : await response.json()) as T;

  const body = (await response.json().catch(() => ({}))) as ErrorBody;
  if (response.status === 401) {
    sessionEnded();
    throw new ApiError('UNAUTHENTICATED', 'Your session has ended. Sign in again.');
  }
  const code = KNOWN[body.code ?? ''] ?? (response.status >= 500 ? 'SERVER' : 'INVALID_INPUT');
  throw new ApiError(code, body.message && response.status < 500 ? body.message : 'Something went wrong. Try again in a moment.');
}
