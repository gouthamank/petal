import { resolve } from 'node:path';
import { defineConfig } from 'electron-vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
    main: {
        build: {
            rollupOptions: {
                input: {
                    index: resolve(__dirname, 'src/main/index.ts'),
                    screenAudioWorker: resolve(__dirname, 'src/main/screenAudioWorker.ts'),
                },
            },
        },
    },
    preload: {
        // Sandboxed preloads must be CJS.
        build: {
            rollupOptions: {
                input: resolve(__dirname, 'src/preload/index.ts'),
                output: { format: 'cjs', entryFileNames: '[name].cjs' },
            },
        },
    },
    renderer: {
        root: resolve(__dirname, 'src/renderer'),
        // Loaded from file:// in production.
        base: './',
        publicDir: resolve(__dirname, '../../packages/app/public'),
        plugins: [react(), tailwindcss()],
        // 5173 is the web client.
        server: { port: 5174, strictPort: true },
        build: { rollupOptions: { input: resolve(__dirname, 'src/renderer/index.html') } },
    },
});
