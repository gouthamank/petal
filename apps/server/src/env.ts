import { z } from 'zod';

const envSchema = z.object({
    PORT: z.coerce.number().int().default(3000),
    CORS_ORIGINS: z
        .string()
        .default('http://localhost:5173,http://localhost:5174')
        .transform((s) =>
            s
                .split(',')
                .map((o) => o.trim())
                .filter(Boolean),
        ),
});

export type Env = z.infer<typeof envSchema>;

export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
    return envSchema.parse(source);
}
