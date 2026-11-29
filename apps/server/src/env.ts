import { availableParallelism } from 'node:os';
import { resolve } from 'node:path';
import { z } from 'zod';

const optional = z
    .string()
    .optional()
    .transform((v) => v || undefined);

const envSchema = z.object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().default(3000),
    CORS_ORIGINS: z
        .string()
        .default('http://localhost:5173,http://localhost:5174,app://petal')
        .transform((s) =>
            s
                .split(',')
                .map((o) => o.trim())
                .filter(Boolean),
        ),
    DATABASE_URL: z.string().default('postgres://petal:petal@localhost:5432/petal'),
    BETTER_AUTH_SECRET: z.string().min(32),
    BETTER_AUTH_URL: z.url().default('http://localhost:3000'),
    APP_URL: z.url().default('http://localhost:5173'),
    DESKTOP_SCHEME: z.string().default('petal'),
    SMTP_URL: z.string().default('smtp://localhost:1025'),
    MAIL_FROM: z.string().default('Petal <no-reply@petal.local>'),
    STORAGE_DIR: z
        .string()
        .default('./storage')
        .transform((p) => resolve(p)),
    RTC_ANNOUNCED_IP: z.string().default('127.0.0.1'),
    RTC_PORT: z.coerce.number().int().default(40000),
    RTC_WORKERS: z.coerce.number().int().min(1).default(Math.min(availableParallelism(), 4)),
    GITHUB_CLIENT_ID: optional,
    GITHUB_CLIENT_SECRET: optional,
    GOOGLE_CLIENT_ID: optional,
    GOOGLE_CLIENT_SECRET: optional,
});

export type Env = z.infer<typeof envSchema>;

export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
    return envSchema.parse(source);
}
