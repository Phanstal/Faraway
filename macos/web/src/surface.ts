export type Surface = 'window' | 'popover' | 'rest';

/**
 * The host loads the same bundle for every surface. It can either append
 * `?surface=` to the URL or seed `window.__farawaySurface` before the app boots
 * (used when the custom scheme handler strips the query).
 */
export function initialSurface(): Surface {
  const seeded = (window as { __farawaySurface?: string }).__farawaySurface;
  const value = seeded ?? new URLSearchParams(window.location.search).get('surface');
  if (value === 'popover' || value === 'rest') return value;
  return 'window';
}
