import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
// Each page is built on its own into one self-contained file: PAGE=play vite build
const page = process.env.PAGE ?? 'index';
export default defineConfig({
  plugins: [viteSingleFile()],
  build: { rollupOptions: { input: `${page}.html` }, outDir: `dist/${page}`, emptyOutDir: true },
});
