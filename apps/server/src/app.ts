import { eq } from 'drizzle-orm';
import Fastify, { type FastifyInstance } from 'fastify';
import cors from '@fastify/cors';
import multipart from '@fastify/multipart';
import { Server } from 'socket.io';
import { MIN_PROTOCOL, parseProtocol, PROTOCOL_HEADER, type ApiErrorBody } from '@petal/protocol';
import { createAuth, type Auth } from './auth';
import { createDb, schema, type Db } from './db';
import type { Env } from './env';
import { AppError, httpStatus } from './errors';
import { registerAuthRoutes } from './routes/auth';
import { registerDmRoutes } from './routes/dms';
import { registerFriendRoutes } from './routes/friends';
import { registerMeRoutes } from './routes/me';
import { registerMessageRoutes } from './routes/messages';
import { registerRoleRoutes } from './routes/roles';
import { registerClientErrorRoutes } from './routes/client-errors';
import { registerServerRoutes } from './routes/servers';
import { createSmtpMailer, type Mailer } from './services/mailer';
import { createDmService } from './services/dms';
import { createFriendService } from './services/friends';
import { createMessageService } from './services/messages';
import { createPermissionService } from './services/permissions';
import { createLimiter } from './services/limits';
import { createPresenceService } from './services/presence';
import { createRoleService } from './services/roles';
import { createServerService } from './services/servers';
import { createLocalStorage, createS3Storage, type Storage } from './services/storage';
import { createRealtime } from './socket/realtime';
import { registerSocketHandlers, SERVER_VERSION } from './socket';
import { createSnapshotService } from './services/snapshot';
import { createUsernames } from './services/users';
import { createVoiceService, type VoiceService } from './voice/service';
import { turnCredentials } from './voice/turn';
import { createWorkerPool, lanAddress } from './voice/workers';
import type { AppServer } from './socket/register';
import { strings } from '@petal/strings';

export interface App {
    http: FastifyInstance;
    io: AppServer;
    auth: Auth;
    db: Db;
    voice: VoiceService;
    sweepOrphans(): Promise<void>;
}

const ORPHAN_UPLOAD_AGE_MS = 24 * 60 * 60 * 1000;
const ORPHAN_SWEEP_INTERVAL_MS = 60 * 60 * 1000;

export interface AppOverrides {
    // Tests read warnings and errors back instead of printing them.
    logLines?: string[];
    mailer?: Mailer;
    storage?: Storage;
}

export async function buildApp(env: Env, overrides: AppOverrides = {}): Promise<App> {
    const database = createDb(env.DATABASE_URL);
    await database.migrate();

    const mailer = overrides.mailer ?? createSmtpMailer(env.SMTP_URL, env.MAIL_FROM);
    const storage =
        overrides.storage ??
        (env.STORAGE_DRIVER === 's3'
            ? createS3Storage({
                  bucket: env.S3_BUCKET!,
                  region: env.S3_REGION,
                  endpoint: env.S3_ENDPOINT,
                  accessKeyId: env.S3_ACCESS_KEY_ID,
                  secretAccessKey: env.S3_SECRET_ACCESS_KEY,
                  forcePathStyle: env.S3_FORCE_PATH_STYLE,
                  prefix: env.S3_PREFIX,
              })
            : createLocalStorage(env.STORAGE_DIR));
    const auth = createAuth(env, database.db, mailer);

    const lines = overrides.logLines;
    const http = Fastify({
        logger: lines
            ? { level: 'warn', stream: { write: (line: string) => void lines.push(line) } }
            : env.NODE_ENV !== 'test',
    });
    await http.register(cors, {
        origin: env.CORS_ORIGINS,
        credentials: true,
        methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE'],
        exposedHeaders: ['set-auth-token'],
    });
    await http.register(multipart);
    http.removeContentTypeParser('application/json');
    http.addContentTypeParser('application/json', { parseAs: 'string' }, (_req, body, done) => {
        if (body === '') return done(null, undefined);
        try {
            done(null, JSON.parse(body as string));
        } catch {
            done(new AppError('BAD_REQUEST', strings.errors.invalidJson), undefined);
        }
    });

    const minProtocol = env.MIN_PROTOCOL_OVERRIDE ?? MIN_PROTOCOL;
    const limits = createLimiter({ enabled: env.RATE_LIMITS === 'on' });
    http.addHook('onRequest', async (request, reply) => {
        const path = request.url.split('?')[0]!;
        if (!path.startsWith('/api/') || request.method === 'OPTIONS') return;
        // Health checks, file URLs and links opened from email or OAuth carry no header.
        if (path === '/api/health' || path.startsWith('/api/files/')) return;
        // A build too old to talk to us is exactly the one whose crashes we want.
        if (path === '/api/client-errors') return;
        if (request.method === 'GET' && path.startsWith('/api/auth/')) return;
        // Pages and redirects the system browser opens for the desktop app.
        if (request.method === 'GET' && path.startsWith('/api/desktop/')) return;
        const protocol = parseProtocol(request.headers[PROTOCOL_HEADER]);
        if (protocol >= minProtocol) return;
        request.log.info({ protocol }, 'client too old');
        return reply.status(426).send({
            error: { code: 'UPGRADE_REQUIRED', message: strings.errors.tooOld },
        });
    });

    http.setErrorHandler((err, request, reply) => {
        const body = (code: ApiErrorBody['error']['code'], message: string): ApiErrorBody => ({
            error: { code, message },
        });
        if (err instanceof AppError) {
            return reply.status(httpStatus[err.code]).send(body(err.code, err.message));
        }
        const status = (err as { statusCode?: number }).statusCode;
        if (status && status < 500) {
            return reply.status(status).send(body('BAD_REQUEST', (err as Error).message));
        }
        request.log.error(err);
        return reply.status(500).send(body('INTERNAL', strings.errors.internal));
    });

    const io: AppServer = new Server(http.server, {
        cors: { origin: env.CORS_ORIGINS, credentials: true },
        // Notices a silently dropped connection within ~15 s instead of the default ~45 s.
        pingInterval: 10_000,
        pingTimeout: 5_000,
        // CORS does not cover WebSocket upgrades; browsers always send Origin, native clients may not.
        allowRequest: (req, done) => {
            const origin = req.headers.origin;
            done(null, !origin || env.CORS_ORIGINS.includes(origin));
        },
    });
    const realtime = createRealtime(io);
    const permissions = createPermissionService(database.db);
    const servers = createServerService(database.db, permissions);
    const roles = createRoleService(database.db, permissions);
    const friends = createFriendService(database.db);
    const dms = createDmService(database.db, friends);
    const messages = createMessageService(database.db, permissions, dms, friends);
    const presence = createPresenceService({ db: database.db, io, servers, dms, friends });
    const pool = await createWorkerPool({
        count: env.RTC_WORKERS,
        announcedIp: env.RTC_ANNOUNCED_IP ?? lanAddress(),
        portBase: env.NODE_ENV === 'test' ? undefined : env.RTC_PORT,
        onDied: () => {
            http.log.fatal('mediasoup worker died');
            process.exit(1);
        },
    });
    const voice = createVoiceService({
        pool,
        resumeGraceMs: env.VOICE_RESUME_GRACE_MS,
        log: http.log,
        iceServers: (userId) =>
            turnCredentials(
                { urls: env.TURN_URLS, secret: env.TURN_SECRET, ttl: env.TURN_TTL },
                userId,
            ),
        permissions,
        io,
        realtime,
        moderation: {
            get: (serverId, userId) => servers.voiceModeration(serverId, userId),
            set: (serverId, userId, patch) => servers.setVoiceModeration(serverId, userId, patch),
        },
        async channelInfo(channelId) {
            const [row] = await database.db
                .select({ serverId: schema.channels.serverId, type: schema.channels.type })
                .from(schema.channels)
                .where(eq(schema.channels.id, channelId));
            if (!row) return null;
            const participantIds = row.type === 'dm' ? await dms.participantIds(channelId) : [];
            return { ...row, participantIds };
        },
    });

    http.get('/api/health', async () => ({ ok: true, version: SERVER_VERSION }));
    registerAuthRoutes(http, auth, env);
    registerClientErrorRoutes(http, { auth, limits });
    registerMeRoutes(
        http,
        auth,
        storage,
        presence,
        createUsernames(database.db),
        async (userId) => {
            for (const serverId of await servers.serverIdsFor(userId)) {
                const member = await servers.getMember(serverId, userId);
                realtime.toServer(serverId).emit('member:upserted', { serverId, member });
            }
            for (const channelId of await dms.channelIdsFor(userId)) {
                for (const id of await dms.participantIds(channelId)) {
                    const dm = await dms.getFor(id, channelId).catch(() => null);
                    if (dm) realtime.toUser(id).emit('dm:upserted', dm);
                }
            }
            for (const otherId of await friends.relatedIds(userId)) {
                const friend = await friends.friendFor(otherId, userId);
                if (friend) realtime.toUser(otherId).emit('friend:upserted', friend);
            }
        },
        limits,
    );
    const refresh = async (serverId: string) => {
        const { channelIds, members } = await permissions.everyMember(serverId);
        realtime.syncChannels(channelIds, members);
        await voice.enforce(serverId, members);
        realtime.toServer(serverId).emit('server:refresh', { serverId });
    };
    registerServerRoutes(http, {
        auth,
        servers,
        permissions,
        roles,
        refresh,
        realtime,
        storage,
        voice,
        presence,
    });
    registerRoleRoutes(http, { auth, roles, refresh });
    registerMessageRoutes(http, { auth, messages, storage, limits });
    registerDmRoutes(http, { auth, dms, realtime, voice });
    registerFriendRoutes(http, { auth, friends, realtime, presence });
    registerSocketHandlers(io, {
        auth,
        servers,
        snapshot: createSnapshotService({ permissions, messages, dms, friends, presence, voice }),
        permissions,
        messages,
        dms,
        presence,
        realtime,
        storage,
        voice,
        log: http.log,
        minProtocol,
        limits,
    });

    const sweepOrphans = async () => {
        const keys = await messages.sweepOrphans(ORPHAN_UPLOAD_AGE_MS).catch((err: unknown) => {
            http.log.error(err);
            return [];
        });
        await Promise.all(keys.map((key) => storage.delete(key).catch(() => {})));
    };
    const sweeper = setInterval(() => void sweepOrphans(), ORPHAN_SWEEP_INTERVAL_MS);
    sweeper.unref();

    http.addHook('onClose', async () => {
        limits.close();
        clearInterval(sweeper);
        pool.close();
        await io.close();
        await database.close();
    });

    return { http, io, auth, db: database.db, voice, sweepOrphans };
}
