import { defineConfig } from 'tsup';

// @petal/* ship as TS source, so they must be bundled.
export default defineConfig({
    entry: ['src/index.ts'],
    format: ['esm'],
    platform: 'node',
    target: 'node22',
    noExternal: [/^@petal\//],
    sourcemap: true,
    clean: true,
});
