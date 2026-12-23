import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// Everything (fonts included) is inlined, so dist/index.html runs offline from a double-click.
export default defineConfig({
  plugins: [react(), tailwindcss(), viteSingleFile()],
  assetsInclude: ['**/*.icc', '**/*.bin'],
  build: { assetsInlineLimit: 1e8, chunkSizeWarningLimit: 4000 },
});
