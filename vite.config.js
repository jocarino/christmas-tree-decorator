import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// Single inlined index.html so dist/ works from file:// as well as any static server.
export default defineConfig({ base: './', plugins: [viteSingleFile()] });
