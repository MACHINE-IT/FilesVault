import { getSessionCookie } from 'better-auth/cookies';
import { NextResponse, type NextRequest } from 'next/server';

/** Screens anyone can open. Everything else needs a session. */
const PUBLIC_PATHS = ['/login', '/sign-up', '/verify-email', '/email-verified', '/forgot-password', '/reset-password', '/two-factor'];
/** Screens that make no sense once signed in. The email links are not here: they must work either way. */
const SIGNED_OUT_ONLY = ['/login', '/sign-up', '/forgot-password'];

const matches = (path: string, list: string[]) => list.some((p) => path === p || path.startsWith(`${p}/`));

/**
 * Content Security Policy with a fresh nonce per page (see Next's content-security-policy guide): only our own
 * scripts run, so injected markup cannot read what is typed. Styles allow inline because React, Radix and the
 * toasts set them at runtime.
 */
function contentSecurityPolicy(nonce: string): string {
  const isDev = process.env.NODE_ENV === 'development';
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${isDev ? " 'unsafe-eval'" : ''}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' blob: data:",
    "font-src 'self'",
    "connect-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join('; ');
}

/** Passes the request on with the policy set. Next reads the nonce from the request header while rendering. */
function withPolicy(request: NextRequest): NextResponse {
  const nonce = btoa(crypto.randomUUID());
  const policy = contentSecurityPolicy(nonce);
  const headers = new Headers(request.headers);
  headers.set('x-nonce', nonce);
  // The page passes this on so sealed passwords carry the server's time, not the device's (lib/seal.ts).
  headers.set('x-server-time', String(Date.now()));
  headers.set('Content-Security-Policy', policy);
  const response = NextResponse.next({ request: { headers } });
  response.headers.set('Content-Security-Policy', policy);
  return response;
}

/**
 * A quick gate for the browser: signed-out visitors go to /login, signed-in ones skip the sign-in screens.
 * It only checks that a session cookie exists. It cannot tell if the session is still valid, so it is a
 * convenience and never the protection. The API checks the session on every request (AuthGuard).
 */
export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const hasSession = getSessionCookie(request, { cookiePrefix: 'lifevault' }) !== null;

  if (!hasSession && !matches(pathname, PUBLIC_PATHS)) {
    const url = new URL('/login', request.url);
    if (pathname !== '/') url.searchParams.set('next', pathname + search);
    return NextResponse.redirect(url);
  }
  if (hasSession && matches(pathname, SIGNED_OUT_ONLY)) return NextResponse.redirect(new URL('/dashboard', request.url));
  return withPolicy(request);
}

export const config = {
  // Skip the API (it has its own guard), build files, and anything with a file extension (icons, manifest).
  matcher: ['/((?!api|_next/static|_next/image|.*\\..*).*)'],
};
