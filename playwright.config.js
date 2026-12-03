import { defineConfig } from '@playwright/test';
import { existsSync } from 'node:fs';

const sysChromium = '/usr/bin/chromium';
export default defineConfig({
  testDir: 'tests',
  timeout: 90_000,
  use: {
    baseURL: 'http://localhost:4173',
    viewport: { width: 1440, height: 900 },
    launchOptions: existsSync(sysChromium) ? { executablePath: sysChromium } : {},
  },
  webServer: { command: 'npm run build && npx vite preview --port 4173 --strictPort', port: 4173, reuseExistingServer: false, timeout: 120_000 },
});
