/**
 * A full page load, not a client-side navigation. Used when the session ends, so every in-memory copy of the
 * person's data and every cache is thrown away with the page.
 */
export function leaveTo(path: string): void {
  window.location.href = path;
}
