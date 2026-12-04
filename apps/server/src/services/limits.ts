export type Bucket = 'send' | 'edit' | 'react' | 'typing' | 'nudge' | 'join' | 'upload' | 'report';

// Burst is how many go through at once; refill is tokens per second after that.
const RULES: Record<Bucket, { burst: number; refill: number }> = {
    send: { burst: 10, refill: 2 },
    edit: { burst: 20, refill: 4 },
    react: { burst: 20, refill: 4 },
    typing: { burst: 3, refill: 1 },
    nudge: { burst: 1, refill: 0.1 },
    join: { burst: 5, refill: 0.5 },
    upload: { burst: 20, refill: 1 / 3 },
    report: { burst: 10, refill: 1 / 6 },
};

const SWEEP_MS = 60_000;

export interface Limiter {
    // `key` is usually a user id; nudges add the channel so each conversation has its own cooldown.
    take(key: string, bucket: Bucket): boolean;
    sweep(): void;
    close(): void;
}

export function createLimiter({
    enabled = true,
    now = Date.now,
}: { enabled?: boolean; now?: () => number } = {}): Limiter {
    const buckets = new Map<string, { tokens: number; at: number; bucket: Bucket }>();
    const level = (entry: { tokens: number; at: number; bucket: Bucket }, t: number) => {
        const { burst, refill } = RULES[entry.bucket];
        return Math.min(burst, entry.tokens + ((t - entry.at) / 1000) * refill);
    };

    const limiter: Limiter = {
        take(key, bucket) {
            // The nudge cooldown is how nudges work, not abuse protection, so it always applies.
            if (!enabled && bucket !== 'nudge') return true;
            const t = now();
            const id = `${key}:${bucket}`;
            const entry = buckets.get(id) ?? { tokens: RULES[bucket].burst, at: t, bucket };
            const tokens = level(entry, t);
            const ok = tokens >= 1;
            buckets.set(id, { tokens: ok ? tokens - 1 : tokens, at: t, bucket });
            return ok;
        },
        // A full bucket is the same as no bucket, so it can go.
        sweep() {
            const t = now();
            for (const [id, entry] of buckets)
                if (level(entry, t) >= RULES[entry.bucket].burst) buckets.delete(id);
        },
        close() {
            clearInterval(timer);
        },
    };
    const timer = setInterval(() => limiter.sweep(), SWEEP_MS);
    timer.unref?.();
    return limiter;
}
