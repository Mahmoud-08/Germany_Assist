import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
// Tailwind runs as a Vite plugin (GM-64): it reads the classes used in src/ and writes only those.
export default defineConfig({
  plugins: [react(), tailwindcss()],
})
