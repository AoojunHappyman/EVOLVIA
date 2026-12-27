import { defineConfig } from '@playwright/test'
const baseURL = 'http://127.0.0.1:8038'
const python = process.env.CI
  ? 'python'
  : process.platform === 'win32'
    ? '.venv\\Scripts\\python.exe'
    : '.venv/bin/python'
export default defineConfig({
  testDir: './e2e',
  testMatch: '**/*.pw.ts',
  timeout: 45000,
  expect: { timeout: 12000 },
  workers: 2,
  reporter: 'list',
  use: { baseURL },
  webServer: {
    command: python + ' -m backend.local serve',
    env: { EVOLVIA_PORT: '8038' },
    url: baseURL + '/api/health',
    timeout: 60000,
  },
  projects: [
    { name: 'chromium', use: { browserName: 'chromium' } },
    { name: 'firefox', use: { browserName: 'firefox' } },
    { name: 'webkit', use: { browserName: 'webkit' } },
    {
      name: 'mobile',
      use: {
        browserName: 'chromium',
        viewport: { width: 390, height: 820 },
        isMobile: true,
        hasTouch: true,
      },
    },
  ],
})
