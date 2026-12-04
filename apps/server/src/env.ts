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
    STORAGE_DRIVER: z.enum(['local', 's3']).default('local'),
    S3_BUCKET: optional,
    S3_REGION: z.string().default('us-east-1'),
    S3_ENDPOINT: optional,
    S3_ACCESS_KEY_ID: optional,
    S3_SECRET_ACCESS_KEY: optional,
    S3_FORCE_PATH_STYLE: z
        .enum(['true', 'false'])
        .default('false')
        .transform((v) => v === 'true'),
    S3_PREFIX: z.string().default(''),
    STORAGE_DIR: z
        .string()
        .default('./storage')
        .transform((p) => resolve(p)),
    RTC_ANNOUNCED_IP: z.string().optional(),
    RTC_PORT: z.coerce.number().int().default(40000),
    TURN_URLS: z
        .string()
        .default('')
        .transform((s) =>
            s
                .split(',')
                .map((u) => u.trim())
                .filter(Boolean),
        ),
    TURN_SECRET: optional,
    TURN_TTL: z.coerce.number().int().min(60).default(86_400),
    VOICE_RESUME_GRACE_MS: z.coerce.number().int().min(0).default(15_000),
    // Raises the accepted client protocol without a rebuild, for testing the update screen.
    MIN_PROTOCOL_OVERRIDE: z.coerce.number().int().min(0).optional(),
    // Off only for tests and e2e, which sign up many people from one address in seconds.
    RATE_LIMITS: z.enum(['on', 'off']).default('on'),
    RTC_WORKERS: z.coerce.number().int().min(1).default(Math.min(availableParallelism(), 4)),
    GITHUB_CLIENT_ID: optional,
    GITHUB_CLIENT_SECRET: optional,
    GOOGLE_CLIENT_ID: optional,
    GOOGLE_CLIENT_SECRET: optional,
});

export type Env = z.infer<typeof envSchema>;

const refined = envSchema.refine((e) => e.STORAGE_DRIVER !== 's3' || !!e.S3_BUCKET, {
    message: 'S3_BUCKET is required when STORAGE_DRIVER=s3',
    path: ['S3_BUCKET'],
});

export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
    return refined.parse(source);
}
