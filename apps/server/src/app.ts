import Fastify, { type FastifyInstance } from 'fastify';
import cors from '@fastify/cors';
import { Server } from 'socket.io';
import type { ClientToServerEvents, ServerToClientEvents } from '@petal/protocol';
import type { Env } from './env';
import { registerSocketHandlers, SERVER_VERSION } from './socket';

export interface App {
    http: FastifyInstance;
    io: Server<ClientToServerEvents, ServerToClientEvents>;
}

export async function buildApp(env: Env): Promise<App> {
    const http = Fastify({ logger: process.env.NODE_ENV !== 'test' });
    await http.register(cors, { origin: env.CORS_ORIGINS, credentials: true });

    http.get('/api/health', async () => ({ ok: true, version: SERVER_VERSION }));

    const io = new Server<ClientToServerEvents, ServerToClientEvents>(http.server, {
        cors: { origin: env.CORS_ORIGINS, credentials: true },
    });
    registerSocketHandlers(io);

    http.addHook('onClose', async () => {
        await io.close();
    });

    return { http, io };
}
