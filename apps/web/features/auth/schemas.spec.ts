import { describe, expect, it } from 'vitest';
import { safeNext } from './schemas';

describe('safeNext', () => {
  it('keeps paths on this site', () => {
    expect(safeNext('/folders/f-1?doc=d1')).toBe('/folders/f-1?doc=d1');
  });

  it.each([null, '', 'https://evil.com', '//evil.com', '/\\evil.com', '/\t/evil.com', '/\n/evil.com', 'javascript:alert(1)', '/.//evil.com', '/a/..//evil.com', '/%2e//evil.com'])('refuses %j', (next) => {
    expect(safeNext(next)).toBe('/dashboard');
  });
});
