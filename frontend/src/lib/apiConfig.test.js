import assert from 'node:assert/strict';
import test from 'node:test';
import { resolveApiConfig } from './apiConfig.js';

test('always targets the real backend (demo mode is permanently off)', () => {
  // VITE_DEMO_MODE is no longer read — demo mode cannot be switched on.
  assert.deepEqual(resolveApiConfig(), {
    apiBaseUrl: '',
    demoMode: false,
  });
});

test('VITE_API_BASE_URL is forwarded as the base URL', () => {
  // A configured base URL is passed through; demo mode stays false.
  assert.deepEqual(resolveApiConfig({ VITE_API_BASE_URL: 'https://api.example.test' }), {
    apiBaseUrl: 'https://api.example.test',
    demoMode: false,
  });
});
