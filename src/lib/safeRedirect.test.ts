import { describe, expect, it } from 'vitest';
import { safeInternalRedirect } from './safeRedirect';

describe('safeInternalRedirect', () => {
  it('préserve un chemin interne, sa query et son fragment', () => {
    expect(safeInternalRedirect('/lessons/abc?mode=resume#summary')).toBe('/lessons/abc?mode=resume#summary');
  });

  it.each([
    'https://example.com',
    '//example.com/path',
    '/\\\\example.com',
    'javascript:alert(1)',
    '/auth/callback',
    '/login',
    null,
    undefined,
  ])('rejette une destination non sûre : %s', (target) => {
    expect(safeInternalRedirect(target)).toBe('/dashboard');
  });

  it('permet une destination interne de repli explicite', () => {
    expect(safeInternalRedirect('https://example.com', '/onboarding')).toBe('/onboarding');
  });
});
