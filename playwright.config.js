import { defineConfig } from '@playwright/test';

const origin = 'http://127.0.0.1:4189';

export default defineConfig({
  testDir: './tests',
  workers: 2,
  outputDir: 'test-results',
  use: {
    baseURL: origin,
    channel: process.env.IMAGE_TOOLKIT_TEST_CHANNEL || undefined,
    viewport: { width: 1440, height: 900 },
  },
  webServer: {
    command: 'npm run build && npm run preview -- --host 127.0.0.1 --port 4189',
    url: origin,
    reuseExistingServer: false,
  },
});
