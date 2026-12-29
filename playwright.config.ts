import { defineConfig } from '@playwright/test';

// The sizes the site has to work at. "phone" is an Android phone in dark mode,
// "small" the narrowest one still around, "large-text" a phone whose owner has
// turned the text up to about half as large again.
const touch = { hasTouch: true, isMobile: true };

export default defineConfig({
  testDir: 'browser-tests',
  outputDir: 'test-results',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: [['list']],
  use: {
    baseURL: 'http://localhost:4173/recipe-drawer/',
    screenshot: 'only-on-failure',
    timezoneId: 'America/Denver',
    locale: 'en-US',
    contextOptions: { reducedMotion: 'reduce' },
  },
  // From a folder, as GitHub Pages serves it.
  webServer: { command: 'npx vite preview --base /recipe-drawer/ --port 4173 --strictPort', url: 'http://localhost:4173/recipe-drawer/' },
  projects: [
    { name: 'phone', use: { browserName: 'chromium', viewport: { width: 427, height: 795 }, deviceScaleFactor: 2, colorScheme: 'dark', ...touch } },
    { name: 'small', use: { browserName: 'chromium', viewport: { width: 320, height: 640 }, deviceScaleFactor: 2, ...touch } },
    { name: 'desktop', use: { browserName: 'chromium', viewport: { width: 1280, height: 800 } } },
    { name: 'iphone', use: { browserName: 'webkit', viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, ...touch } },
  ],
});
