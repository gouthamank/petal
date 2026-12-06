import { z } from 'zod';
import { strings } from '@petal/strings';
import type { AckError } from './ack';

export const USERNAME_MIN = 3;
export const USERNAME_MAX = 32;
export const USERNAME_CHANGE_COOLDOWN_HOURS = 24;

// Codes Petal adds to better-auth's errors, whose own `code` field is any string.
export const AUTH_ERROR_CODES = {
    invalidUsername: 'INVALID_USERNAME',
    usernameTaken: 'USERNAME_TAKEN',
} as const;

export const usernameSchema = z
    .string()
    .trim()
    .toLowerCase()
    .min(USERNAME_MIN, strings.auth.username.invalid)
    .max(USERNAME_MAX, strings.auth.username.invalid)
    .regex(/^[a-z0-9_.]+$/, strings.auth.username.invalid)
    .refine((v) => !v.startsWith('.') && !v.endsWith('.') && !v.includes('..'), {
        message: strings.errors.validation.usernameDots,
    });

export function suggestUsername(source: string): string {
    const base = source
        .normalize('NFKD')
        .toLowerCase()
        .replace(/[^a-z0-9_.]+/g, '')
        .replace(/\.{2,}/g, '.')
        .replace(/^\.+|\.+$/g, '')
        .slice(0, USERNAME_MAX - 5);
    return base.length >= USERNAME_MIN ? base : `user${base}`;
}

export const usernameAvailability = z.object({ available: z.boolean() });
export type UsernameAvailability = z.infer<typeof usernameAvailability>;

export const dmPolicies = ['servers', 'friends', 'nobody'] as const;
export const friendRequestPolicies = ['everyone', 'servers', 'friendsOfFriends', 'nobody'] as const;
export const activityPolicies = ['friends', 'nobody'] as const;

export const privacySchema = z.object({
    dmPolicy: z.enum(dmPolicies),
    friendRequestPolicy: z.enum(friendRequestPolicies),
    activityPolicy: z.enum(activityPolicies),
});
export type Privacy = z.infer<typeof privacySchema>;
export const updatePrivacyInput = privacySchema.partial();

export const meSchema = z.object({
    id: z.string(),
    name: z.string(),
    username: z.string(),
    email: z.string(),
    image: z.string().nullable(),
    emailVerified: z.boolean(),
    status: z.enum(['online', 'idle', 'dnd', 'invisible']),
    statusText: z.string().nullable(),
    privacy: privacySchema,
});
export type Me = z.infer<typeof meSchema>;

export const updateMeInput = z
    .object({
        name: z.string().trim().min(1).max(32).optional(),
        username: usernameSchema.optional(),
    })
    .refine((v) => v.name !== undefined || v.username !== undefined, {
        message: strings.errors.validation.nothingToUpdate,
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

const capped = (max: number) => z.string().transform((v) => v.slice(0, max));

// Crashes the app saw; sent best-effort, so the server trims rather than refuses long ones.
export const clientErrorInput = z.object({
    message: capped(2048),
    stack: capped(8192).optional(),
    source: z.enum(['boundary', 'window', 'rejection']),
    url: capped(2048),
    appVersion: capped(64),
    protocol: z.number().int(),
    platform: capped(64),
});
export type ClientErrorInput = z.input<typeof clientErrorInput>;
