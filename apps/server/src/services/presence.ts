import { eq } from 'drizzle-orm';
import type { Presence, PresenceStatus, SelectableStatus } from '@petal/protocol';
import { schema, type Db } from '#server/db';
import { rooms } from '#server/socket/realtime';
import type { AppServer } from '#server/socket/register';
import type { DmService } from './dms';
import type { ServerService } from './servers';
import type { FriendService } from './friends';

const { user } = schema;

interface Chosen {
    status: SelectableStatus;
    text: string | null;
}

export function createPresenceService(deps: {
    db: Db;
    io: AppServer;
    servers: ServerService;
    dms: DmService;
    friends: FriendService;
}) {
    const { db, io, servers, dms, friends } = deps;
    const sockets = new Map<string, Map<string, boolean>>();
    const chosen = new Map<string, Chosen>();
    const lastSent = new Map<string, string>();

    function effective(userId: string): Presence {
        const mine = sockets.get(userId);
        const pick = chosen.get(userId);
        if (!mine?.size || !pick || pick.status === 'invisible')
            return { userId, status: 'offline', text: null };
        const allIdle = [...mine.values()].every(Boolean);
        const status: PresenceStatus = pick.status === 'online' && allIdle ? 'idle' : pick.status;
        return { userId, status, text: pick.text };
    }

    async function audience(userId: string): Promise<string[]> {
        const [serverIds, partners, mutual] = await Promise.all([
            servers.serverIdsFor(userId),
            dms.partnerIds(userId),
            friends.friendIds(userId),
        ]);
        return [
            rooms.user(userId),
            ...serverIds.map(rooms.server),
            ...[...partners, ...mutual].map(rooms.user),
        ];
    }

    async function publish(userId: string, force = false) {
        const presence = effective(userId);
        const key = `${presence.status}|${presence.text ?? ''}`;
        if (!force && lastSent.get(userId) === key) return;
        lastSent.set(userId, key);
        io.to(await audience(userId)).emit('presence', presence);
    }

    async function load(userId: string): Promise<Chosen> {
        const [row] = await db
            .select({ status: user.status, text: user.statusText })
            .from(user)
            .where(eq(user.id, userId));
        return { status: row?.status ?? 'online', text: row?.text ?? null };
    }

    return {
        effective,
        publish,

        async connect(userId: string, socketId: string) {
            if (!chosen.has(userId)) chosen.set(userId, await load(userId));
            const mine = sockets.get(userId) ?? new Map<string, boolean>();
            mine.set(socketId, false);
            sockets.set(userId, mine);
            await publish(userId);
        },

        async disconnect(userId: string, socketId: string) {
            const mine = sockets.get(userId);
            mine?.delete(socketId);
            if (!mine?.size) {
                sockets.delete(userId);
                chosen.delete(userId);
            }
            await publish(userId);
            if (!mine?.size) lastSent.delete(userId);
        },

        async setIdle(userId: string, socketId: string, idle: boolean) {
            const mine = sockets.get(userId);
            if (!mine?.has(socketId)) return;
            mine.set(socketId, idle);
            await publish(userId);
        },

        async set(userId: string, next: { status: SelectableStatus; text?: string | null }) {
            const current = chosen.get(userId) ?? (await load(userId));
            const value: Chosen = {
                status: next.status,
                text: next.text === undefined ? current.text : next.text || null,
            };
            await db
                .update(user)
                .set({ status: value.status, statusText: value.text })
                .where(eq(user.id, userId));
            if (sockets.has(userId)) chosen.set(userId, value);
            await publish(userId, true);
            return value;
        },

        async chosenFor(userId: string): Promise<Chosen> {
            return chosen.get(userId) ?? load(userId);
        },

        async snapshotFor(userId: string): Promise<Presence[]> {
            const [contacts, partners] = await Promise.all([
                dms.contactIds(userId),
                dms.partnerIds(userId),
            ]);
            const visible = new Set([...contacts, ...partners, userId]);
            return [...visible]
                .filter((id) => sockets.has(id))
                .map(effective)
                .filter((p) => p.status !== 'offline');
        },
    };
}

export type PresenceService = ReturnType<typeof createPresenceService>;
