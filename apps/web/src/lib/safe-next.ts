/**
 * Returns a same-origin path from a `next` query value, or null when the value is missing or points elsewhere
 * (absolute URLs to other origins, protocol-relative `//host` paths). See lesson open-redirect-guard.
 */
export function safeNextPath(raw: string | null): string | null {
  if (!raw) {
    return null;
  }
  try {
    const resolved = new URL(raw, window.location.origin);
    if (resolved.origin !== window.location.origin || resolved.pathname.startsWith('//')) {
      return null;
    }
    return `${resolved.pathname}${resolved.search}${resolved.hash}`;
  } catch {
    return null;
  }
}

/** Builds `?next=<path>` for links between the login and registration pages, keeping only safe values. */
export function nextQuery(raw: string | null): string {
  const path = safeNextPath(raw);
  return path ? `?next=${encodeURIComponent(path)}` : '';
}
