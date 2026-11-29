import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const backend = process.env.PETAL_BACKEND ?? 'http://localhost:3000';

export default defineConfig({
    plugins: [react(), tailwindcss()],
    publicDir: fileURLToPath(new URL('../../packages/app/public', import.meta.url)),
    server: {
        proxy: {
            '/api': backend,
            '/socket.io': { target: backend, ws: true },
        },
    },
});
