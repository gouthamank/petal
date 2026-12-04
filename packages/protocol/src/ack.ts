import { z } from 'zod';

export const errorCodes = [
    'BAD_REQUEST',
    'UNAUTHORIZED',
    'FORBIDDEN',
    'NOT_FOUND',
    'CONFLICT',
    'UPGRADE_REQUIRED',
    'RATE_LIMITED',
    'INTERNAL',
] as const;

export const ackErrorSchema = z.object({
    code: z.enum(errorCodes),
    message: z.string(),
});

export type AckError = z.infer<typeof ackErrorSchema>;

export type Ack<T> = { ok: true; data: T } | { ok: false; error: AckError };

export const ackOk = <T>(data: T): Ack<T> => ({ ok: true, data });
export const ackErr = (code: AckError['code'], message: string): Ack<never> => ({
    ok: false,
    error: { code, message },
});
