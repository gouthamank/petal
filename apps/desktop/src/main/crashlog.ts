import { appendFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { app } from 'electron';

// Main-process crashes have nowhere else to go in a packaged app, so they land in the OS logs folder.
export function installCrashLog(): void {
    const write = (kind: string, err: unknown) => {
        try {
            const dir = app.getPath('logs');
            mkdirSync(dir, { recursive: true });
            const detail = err instanceof Error ? (err.stack ?? err.message) : String(err);
            appendFileSync(
                join(dir, 'main.log'),
                `${new Date().toISOString()} ${kind} ${detail}\n`,
            );
        } catch {
            // Nothing left to report to.
        }
    };
    process.on('uncaughtException', (err) => {
        write('uncaught exception', err);
        app.exit(1);
    });
    process.on('unhandledRejection', (err) => write('unhandled rejection', err));
}
