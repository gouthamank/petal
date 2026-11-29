import { z } from 'zod';
import type { AckError } from './ack';

export const meSchema = z.object({
    id: z.string(),
    name: z.string(),
    email: z.string(),
    image: z.string().nullable(),
    emailVerified: z.boolean(),
    status: z.enum(['online', 'idle', 'dnd', 'invisible']),
    statusText: z.string().nullable(),
});
export type Me = z.infer<typeof meSchema>;

export const updateMeInput = z.object({
    name: z.string().trim().min(1).max(32),
});
export type UpdateMeInput = z.infer<typeof updateMeInput>;

export const oauthProviders = ['github', 'google'] as const;
export type OAuthProvider = (typeof oauthProviders)[number];

export const configSchema = z.object({
    providers: z.array(z.enum(oauthProviders)),
    appUrl: z.string(),
});
export type PublicConfig = z.infer<typeof configSchema>;

export interface ApiErrorBody {
    error: AckError;
}

export const AVATAR_MAX_BYTES = 2 * 1024 * 1024;
export const AVATAR_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'] as const;
