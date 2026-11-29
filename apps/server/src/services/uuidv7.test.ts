import { describe, expect, it } from 'vitest';
import { uuidv7 } from './uuidv7';

describe('uuidv7', () => {
    it('is a valid v7 uuid', () => {
        expect(uuidv7()).toMatch(
            /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
        );
    });

    it('sorts in creation order, even within the same millisecond', () => {
        const ids = Array.from({ length: 500 }, () => uuidv7(1_800_000_000_000));
        expect([...ids].sort()).toEqual(ids);
        expect(new Set(ids).size).toBe(ids.length);
        expect(uuidv7(1_800_000_000_100) > ids.at(-1)!).toBe(true);
    });
});
