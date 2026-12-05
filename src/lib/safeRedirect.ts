const DEFAULT_REDIRECT = '/dashboard';
const BLOCKED_PATHS = new Set(['/login', '/register', '/auth/callback']);

/** Keep auth redirects same-origin and prevent protocol-relative or backslash-based URLs. */
export function safeInternalRedirect(target: unknown, fallback = DEFAULT_REDIRECT): string {
  if (typeof target !== 'string' || !target.startsWith('/') || target.startsWith('//') || target.includes('\\')) {
    return fallback;
  }

  try {
    const url = new URL(target, 'https://eduschole.invalid');
    if (url.origin !== 'https://eduschole.invalid' || BLOCKED_PATHS.has(url.pathname)) return fallback;
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return fallback;
  }
}
