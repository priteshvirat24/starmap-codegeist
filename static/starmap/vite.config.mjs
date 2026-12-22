import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Forge's CDN can reject CORS-mode asset loads, so strip the `crossorigin`
// attribute Vite adds to <script type="module"> and <link> tags in index.html.
const stripCrossorigin = () => ({
  name: 'strip-crossorigin',
  enforce: 'post',
  transformIndexHtml: (html) => html.replace(/\s+crossorigin(=("[^"]*"|'[^']*'))?/g, ''),
});

// Forge serves Custom UI from a sub-path, so every asset URL must be relative.
export default defineConfig({
  base: './',
  plugins: [react(), stripCrossorigin()],
  build: {
    outDir: 'build',
    emptyOutDir: true,
    target: 'es2020',
    sourcemap: false,
    assetsInlineLimit: 0,
    // No modulepreload helper: it injects <link crossorigin> for dynamic imports.
    modulePreload: false,
    chunkSizeWarningLimit: 600,
  },
  server: { port: 5173 },
});
