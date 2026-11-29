import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { defineConfig, devices } from '@playwright/test';

// Own ports and database so a run never touches the dev stack.
const SERVER_PORT = 3100;
const WEB_PORT = 5180;
const WEB_URL = `http://localhost:${WEB_PORT}`;
const E2E_DATABASE_URL = 'postgres://petal:petal@localhost:5432/petal_e2e';

export default defineConfig({
    testDir: './tests',
    fullyParallel: false,
    workers: 1,
    timeout: 90_000,
    expect: { timeout: 15_000 },
    retries: process.env.CI ? 1 : 0,
    reporter: process.env.CI ? 'github' : 'list',
    use: {
        baseURL: WEB_URL,
        trace: 'retain-on-failure',
        permissions: ['microphone', 'camera'],
        launchOptions: {
            args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'],
        },
    },
    projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
    webServer: [
        {
            command: 'node reset-db.mjs && pnpm --filter @petal/server exec tsx src/index.ts',
            url: `http://localhost:${SERVER_PORT}/api/health`,
            reuseExistingServer: false,
            timeout: 60_000,
            env: {
                PORT: String(SERVER_PORT),
                DATABASE_URL: E2E_DATABASE_URL,
                BETTER_AUTH_SECRET: 'e2e-secret-e2e-secret-e2e-secret!!',
                BETTER_AUTH_URL: WEB_URL,
                APP_URL: WEB_URL,
                CORS_ORIGINS: WEB_URL,
                SMTP_URL: 'smtp://localhost:1025',
                STORAGE_DIR: mkdtempSync(join(tmpdir(), 'petal-e2e-')),
                RTC_ANNOUNCED_IP: '127.0.0.1',
                RTC_PORT: '41000',
                RTC_WORKERS: '1',
            },
        },
        {
            // A built preview, so a running dev server for the same project does not block it.
            command: `pnpm --filter @petal/web build && pnpm --filter @petal/web exec vite preview --port ${WEB_PORT} --strictPort`,
            url: WEB_URL,
            reuseExistingServer: false,
            timeout: 120_000,
            env: { PETAL_BACKEND: `http://localhost:${SERVER_PORT}` },
        },
    ],
});
