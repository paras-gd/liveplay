import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Vite is the dev server and bundler. `npm run dev` serves the app with
// instant reloads; `npm run build` produces static files in /dist that any
// static host (Vercel, Netlify, GitHub Pages) can serve.
export default defineConfig({
  plugins: [react()],
  // The tracking worker is an ES module (it imports MediaPipe)
  worker: { format: 'es' },
});
