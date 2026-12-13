import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
// Tailwind runs as a Vite plugin (GM-64): it reads the classes used in src/ and writes only those.
export default defineConfig({
  plugins: [react(), tailwindcss()],
  // Always 5173, and an error if it is taken, instead of Vite quietly picking 5174. The API's CORS
  // (WEB_ORIGIN) and the Google sign-in's allowed origin are both exactly http://localhost:5173,
  // so on any other port logging in and the API calls would fail in confusing ways.
  server: { port: 5173, strictPort: true },
})
