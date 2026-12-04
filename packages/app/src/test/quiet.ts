import { onTestFinished, vi } from 'vitest';

// For tests that crash on purpose: drops the expected logging so anything unexpected still stands out.
export function quietErrors(...expected: Array<string | RegExp>) {
    const matches = (args: unknown[]) => {
        const text = args.map((a) => (a instanceof Error ? a.message : String(a))).join(' ');
        return (
            text.includes('The above error occurred') ||
            text.includes('Error in route match') ||
            expected.some((e) => (typeof e === 'string' ? text.includes(e) : e.test(text)))
        );
    };
    for (const level of ['error', 'warn'] as const) {
        const original = console[level];
        const spy = vi.spyOn(console, level).mockImplementation((...args: unknown[]) => {
            if (!matches(args)) original(...args);
        });
        onTestFinished(() => spy.mockRestore());
    }
}
