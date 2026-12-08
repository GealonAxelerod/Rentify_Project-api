// Resolve the frontend's API target.
//
// The real backend is the ONLY target. In dev the Vite dev server proxies
// /api → the local API (see vite.config.js); in prod the build assumes
// same-origin /api and the host can point VITE_API_BASE_URL at the API.
//
// Demo mode (the in-browser mock) has been removed: the app always talks to
// the real backend. `resolveApiConfig` still returns a `demoMode` key for
// backward compatibility, but it is now hard-locked to `false`, so the
// VITE_DEMO_MODE flag and the old /dev localStorage toggle can no longer
// switch the app back to mock data. The mock code in lib/api.js remains in
// the file but is unreachable from the browser.

const env = (import.meta.env || {})

export function resolveApiConfig(overrides = {}) {
  // `overrides` lets tests / SSR inject env values; it only feeds the base URL.
  const source = { ...(import.meta.env || {}), ...overrides }

  const apiBaseUrl = (source.VITE_API_BASE_URL || '').trim()

  // Demo mode is permanently disabled — the VITE_DEMO_MODE flag and the old
  // /dev localStorage toggle are no longer read. Always use the real backend.
  return { apiBaseUrl, demoMode: false }
}
