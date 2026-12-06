import { errorCodes, type AckError } from '@petal/protocol';
import { strings } from '@petal/strings';
import { ApiError } from './api';

const e = strings.ui.errors;

// A socket ack that came back with an error, kept with its code so callers can tell kinds apart.
export class AckFailure extends Error {
    constructor(
        readonly code: AckError['code'],
        message: string,
    ) {
        super(message);
    }
}

const coded = (err: unknown): { code: string; message: string } | null => {
    if (err instanceof ApiError || err instanceof AckFailure) return err;
    const o = err as { code?: unknown; message?: unknown } | null;
    return o && typeof o.message === 'string' && errorCodes.includes(o.code as AckError['code'])
        ? (o as { code: string; message: string })
        : null;
};

// Socket.io's own wording when an ack never arrives.
const timedOut = (err: unknown) => (err as Error | null)?.message === 'operation has timed out';

// Server messages are written for people; anything else (browser, library, bug) gets the fallback.
export function errorMessage(err: unknown, fallback: string = strings.ui.errorFallback): string {
    const known = coded(err);
    if (known) {
        if (known.code === 'NETWORK') return e.network;
        if (known.code === 'RATE_LIMITED') return strings.shell.rateLimited;
        if (known.code === 'INTERNAL') return e.internal;
        return known.message || fallback;
    }
    if (timedOut(err)) return e.timeout;
    return fallback;
}
