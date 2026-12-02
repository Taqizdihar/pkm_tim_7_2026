import { defineConfig } from '@playwright/test';

const tutorialBrowser=process.env.PHASE9G_BROWSER||process.env.PHASE9F_BROWSER;
const browserName=tutorialBrowser==='firefox'||tutorialBrowser==='webkit'?tutorialBrowser:'chromium';
const previewUrl=process.env.PHASE9G_PREVIEW_URL||process.env.PHASE9F_PREVIEW_URL;

export default defineConfig({
  testDir: './tests/browser',
  outputDir: '.artifacts/browser',
  workers: 1,
  use: { baseURL: previewUrl||'http://localhost:3000', browserName, channel: browserName==='chromium'?(process.env.PLAYWRIGHT_CHANNEL||'msedge'):undefined },
  webServer: previewUrl?undefined:{ command: 'npm run dev', url: 'http://localhost:3000', reuseExistingServer: true },
});
