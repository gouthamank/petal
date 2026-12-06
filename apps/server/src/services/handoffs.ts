import { randomUUID } from 'node:crypto';

// A browser page handing a session to the desktop app, and the one-time tokens it gave out, so the
// page can tell once the app has used one. In memory: a handoff lives for minutes on one process.

const TTL_MS = 15 * 60_000;

export interface Handoffs {
    create(): string;
    // False for an unknown or expired handoff.
    issued(handoff: string, token: string): boolean;
    used(token: string): void;
    // Null for an unknown or expired handoff.
    done(handoff: string): boolean | null;
}

export function createHandoffs(now = () => Date.now()): Handoffs {
    const handoffs = new Map<string, { created: number; done: boolean }>();
    const tokens = new Map<string, string>();

    const live = (id: string) => {
        const entry = handoffs.get(id);
        if (entry && now() - entry.created < TTL_MS) return entry;
        if (entry) handoffs.delete(id);
        return undefined;
    };
    const prune = () => {
        for (const [id] of handoffs) live(id);
        for (const [token, id] of tokens) if (!handoffs.has(id)) tokens.delete(token);
    };

    return {
        create() {
            prune();
            const id = randomUUID();
            handoffs.set(id, { created: now(), done: false });
            return id;
        },
        issued(handoff, token) {
            if (!live(handoff)) return false;
            tokens.set(token, handoff);
            return true;
        },
        used(token) {
            const id = tokens.get(token);
            const entry = id && live(id);
            if (entry) entry.done = true;
            tokens.delete(token);
        },
        done(handoff) {
            return live(handoff)?.done ?? null;
        },
    };
}
