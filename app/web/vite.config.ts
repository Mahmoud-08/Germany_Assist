import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

// https://vite.dev/config/
// Tailwind runs as a Vite plugin (GM-64): it reads the classes used in src/ and writes only those.
export default defineConfig({
  plugins: [react(), tailwindcss()],
  // Always 5173, and an error if it is taken, instead of Vite quietly picking 5174. The API's CORS
  // (WEB_ORIGIN) and the Google sign-in's allowed origin are both exactly http://localhost:5173,
  // so on any other port logging in and the API calls would fail in confusing ways.
  server: { port: 5173, strictPort: true },
  // The tests that call the API read the address from VITE_API_URL, which lives in the untracked
  // .env. CI has no .env, so without this every request went to "undefined/me/..." and those
  // tests failed on GitHub while passing here. The tests use a fake fetch, so the value is only
  // a base address.
  test: { env: { VITE_API_URL: 'http://localhost:3000' } },
})
