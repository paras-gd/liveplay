import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Vite is the dev server and bundler. `npm run dev` serves the app with
// instant reloads; `npm run build` produces static files in /dist that any
// static host (Vercel, Netlify, GitHub Pages) can serve.
export default defineConfig({
  plugins: [react()],
  // The path the site is served from. GitHub Pages serves it from
  // /liveplay/, so `npm run deploy` sets BASE_PATH; locally it's /.
  // Code that fetches files (sounds, MediaPipe) builds its URLs from
  // import.meta.env.BASE_URL, which follows this.
  base: process.env.BASE_PATH ?? '/',
  // The tracking worker is an ES module (it imports MediaPipe)
  worker: { format: 'es' },
});
