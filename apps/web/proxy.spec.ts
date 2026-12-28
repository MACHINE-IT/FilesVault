import { NextRequest } from 'next/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { proxy } from './proxy';

const request = (path: string, cookie?: string) => new NextRequest(`http://localhost:3000${path}`, { headers: cookie ? { cookie } : {} });
const COOKIE = 'filesvault.session_token=abc.def';
const redirectedTo = (response: Response) => response.headers.get('location');
const apiAnswers = (status: number) => vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(null, { status })));

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('proxy', () => {
  it('sends a visitor without a cookie to sign in', async () => {
    expect(redirectedTo(await proxy(request('/dashboard')))).toBe('http://localhost:3000/login?next=%2Fdashboard');
  });

  it('skips the sign-in screen while the session works', async () => {
    apiAnswers(200);
    expect(redirectedTo(await proxy(request('/login', COOKIE)))).toBe('http://localhost:3000/dashboard');
  });

  it('shows the sign-in screen when the cookie has outlived its session', async () => {
    apiAnswers(401);
    expect(redirectedTo(await proxy(request('/login?next=%2Fdashboard', COOKIE)))).toBeNull();
  });

  it('shows the sign-in screen when the API cannot be reached', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('fetch failed')));
    expect(redirectedTo(await proxy(request('/login', COOKIE)))).toBeNull();
  });
});
