import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { useRouter } from '@tanstack/react-router';
import type { Member, ServerDetail, ServerSummary } from '@petal/protocol';
import { sortChannels, upsertBy } from './channels';
import { dmTitle, type Dm } from '@petal/protocol';
import { ring, stopRinging } from './calls';
import { dmFor, dmKeys, noteDmMessage, removeDm, upsertDm } from './dms';
import { addSystemLine, noteNudge } from './ephemeral';
import { isIdle, watchIdle } from './idle';
import { replacePresence, setPresence } from './presence';
import { markDeleted, setReactions, upsertMessage } from './messages';
import { noteMessage, serverIdForChannel } from './reads';
import { clearTyping, noteTyping } from './typing';
import { endVoice, voiceDisconnected, voiceReconnected } from '#app/voice/controller';
import { participants, setParticipants } from '#app/voice/store';
import { keys } from './queries';
import { useServices } from './services';
import { createSocket, type PetalSocket } from './socket';
import { flash } from './status';

export type ConnectionState = 'connecting' | 'online' | 'offline';

interface RealtimeValue {
    socket: PetalSocket | null;
    state: ConnectionState;
}

const RealtimeContext = createContext<RealtimeValue>({ socket: null, state: 'connecting' });

const removalText = {
    left: 'you left',
    kicked: 'you were removed from',
    deleted: 'server deleted:',
};

export function RealtimeProvider({ meId, children }: { meId: string; children: ReactNode }) {
    const { platform, tokens, queryClient: qc } = useServices();
    const router = useRouter();
    const [value, setValue] = useState<RealtimeValue>({ socket: null, state: 'connecting' });

    useEffect(() => {
        const socket = createSocket(platform.serverUrl, tokens.get());
        let connectedOnce = false;
        setValue({ socket, state: 'connecting' });

        const setState = (state: ConnectionState) => setValue({ socket, state });
        const updateDetail = (serverId: string, fn: (d: ServerDetail) => ServerDetail) =>
            qc.setQueryData<ServerDetail>(keys.server(serverId), (d) => (d ? fn(d) : d));
        const updateList = (fn: (list: ServerSummary[]) => ServerSummary[]) =>
            qc.setQueryData<ServerSummary[]>(keys.servers, (list) => (list ? fn(list) : list));
        const params = () =>
            router.state.matches.at(-1)?.params as { serverId?: string; channelId?: string };

        const quiet = () => qc.getQueryData<{ status: string } | null>(keys.me)?.status === 'dnd';
        const dmName = (channelId: string) => {
            const dm = dmFor(qc, channelId);
            return dm ? dmTitle(dm, meId) : 'a conversation';
        };

        const memberName = (channelId: string, userId: string, fallback: string) => {
            const dmUser = dmFor(qc, channelId)?.participants.find((p) => p.userId === userId);
            if (dmUser) return dmUser.name;
            const serverId = serverIdForChannel(qc, channelId);
            const member = serverId
                ? qc
                      .getQueryData<Member[]>(keys.members(serverId))
                      ?.find((m) => m.userId === userId)
                : undefined;
            return member?.nickname ?? member?.name ?? fallback;
        };

        socket.on('hello', () => {
            participants.set({});
            if (connectedOnce) {
                void qc.invalidateQueries();
                void voiceReconnected(socket);
            }
            connectedOnce = true;
            setState('online');
        });
        socket.on('disconnect', () => {
            setState('offline');
            voiceDisconnected();
        });
        socket.on('voice:participants', ({ channelId, participants: list }) => {
            setParticipants(channelId, list);
            if (!list.length || list.some((p) => p.userId === meId)) stopRinging(channelId);
        });
        socket.on('presence', (entry) => {
            setPresence(entry);
            if (entry.userId === meId) void qc.invalidateQueries({ queryKey: keys.me });
        });
        socket.on('presence:snapshot', ({ entries }) => replacePresence(entries));
        socket.on('dm:upserted', (dm) => {
            if (qc.getQueryData<Dm[]>(dmKeys.list)) upsertDm(qc, dm);
            else void qc.invalidateQueries({ queryKey: dmKeys.list });
        });
        socket.on('dm:removed', ({ channelId }) => {
            removeDm(qc, channelId);
            stopRinging(channelId);
            if (params().channelId === channelId) void router.navigate({ to: '/' });
        });
        socket.on('call:ring', (call) => {
            if (call.userId !== meId) ring(call);
        });
        socket.on('call:declined', ({ channelId, userId }) => {
            if (userId === meId) stopRinging(channelId);
            else flash(`${memberName(channelId, userId, 'someone')} declined the call`);
        });
        socket.on('voice:ended', ({ reason }) => void endVoice(reason));
        socket.on('connect_error', () => setState('offline'));

        socket.on('server:joined', (summary) =>
            updateList((list) => upsertBy(list, summary, (s) => s.id)),
        );

        socket.on('server:updated', (server) => {
            updateList((list) => list.map((s) => (s.id === server.id ? { ...s, ...server } : s)));
            updateDetail(server.id, (d) => ({ ...d, server }));
        });

        socket.on('server:removed', ({ serverId, reason }) => {
            const name = qc
                .getQueryData<ServerSummary[]>(keys.servers)
                ?.find((s) => s.id === serverId)?.name;
            updateList((list) => list.filter((s) => s.id !== serverId));
            qc.removeQueries({ queryKey: keys.server(serverId) });
            qc.removeQueries({ queryKey: keys.members(serverId) });
            if (params().serverId === serverId) {
                void router.navigate({ to: '/' });
                if (reason !== 'left' && name) flash(`${removalText[reason]} ${name}`, 'error');
            }
        });

        socket.on('channel:upserted', (channel) =>
            updateDetail(channel.serverId, (d) => ({
                ...d,
                channels: sortChannels(upsertBy(d.channels, channel, (c) => c.id)),
            })),
        );

        socket.on('channel:deleted', ({ serverId, channelId }) => {
            updateDetail(serverId, (d) => ({
                ...d,
                channels: d.channels.filter((c) => c.id !== channelId),
            }));
            if (params().channelId === channelId) {
                void router.navigate({ to: '/servers/$serverId', params: { serverId } });
            }
        });

        socket.on('channels:reordered', ({ serverId, channels }) =>
            updateDetail(serverId, (d) => ({ ...d, channels: sortChannels(channels) })),
        );

        socket.on('member:upserted', ({ serverId, member }) => {
            qc.setQueryData<Member[]>(keys.members(serverId), (list) =>
                list ? upsertBy(list, member, (m) => m.userId) : list,
            );
            if (member.userId === meId) {
                updateDetail(serverId, (d) => ({ ...d, role: member.role }));
                updateList((list) =>
                    list.map((s) => (s.id === serverId ? { ...s, role: member.role } : s)),
                );
            }
        });

        socket.on('member:removed', ({ serverId, userId }) =>
            qc.setQueryData<Member[]>(keys.members(serverId), (list) =>
                list?.filter((m) => m.userId !== userId),
            ),
        );

        socket.on('message:created', (message) => {
            upsertMessage(qc, message);
            const mine = message.authorId === meId;
            const mentionsMe = !mine && message.mentions.includes(meId);
            noteMessage(qc, message.channelId, message.id, mine, mentionsMe);
            if (message.authorId) clearTyping(message.channelId, message.authorId);
            const viewing = params().channelId === message.channelId;
            const known = noteDmMessage(qc, message, mine);
            if (!known && !serverIdForChannel(qc, message.channelId)) {
                void qc.invalidateQueries({ queryKey: dmKeys.list });
            }
            if (known && !mine && !viewing && !quiet()) {
                const dm = dmFor(qc, message.channelId);
                flash(
                    dm?.kind === 'group'
                        ? `${message.authorName} in ${dmName(message.channelId)}`
                        : `new message from ${message.authorName}`,
                );
                return;
            }
            if (mentionsMe && !viewing && !quiet()) {
                const serverId = serverIdForChannel(qc, message.channelId);
                const channel = serverId
                    ? qc
                          .getQueryData<ServerDetail>(keys.server(serverId))
                          ?.channels.find((c) => c.id === message.channelId)
                    : undefined;
                const who = message.authorId
                    ? memberName(message.channelId, message.authorId, message.authorName)
                    : message.authorName;
                flash(`${who} mentioned you${channel ? ` in #${channel.name}` : ''}`);
            }
        });
        socket.on('message:updated', (message) => upsertMessage(qc, message));
        socket.on('message:deleted', ({ channelId, messageId }) =>
            markDeleted(qc, channelId, messageId),
        );
        socket.on('reaction:updated', ({ channelId, messageId, reactions }) =>
            setReactions(qc, channelId, messageId, reactions),
        );

        socket.on('typing', ({ channelId, userId, name }) => {
            if (userId !== meId) noteTyping(channelId, userId, memberName(channelId, userId, name));
        });
        socket.on('nudge', ({ channelId, userId, name: rawName }) => {
            const name = memberName(channelId, userId, rawName);
            addSystemLine(channelId, `${name} sent a nudge`);
            if (quiet()) return;
            if (params().channelId === channelId) {
                noteNudge(channelId);
                platform.shakeWindow?.();
            } else if (serverIdForChannel(qc, channelId) || dmFor(qc, channelId)) {
                flash(`${name} nudged you`);
            }
        });

        const stopIdle = watchIdle((idle) => {
            if (socket.connected) void socket.emitWithAck('presence:idle', { idle });
        });
        socket.on('hello', () => {
            if (isIdle()) void socket.emitWithAck('presence:idle', { idle: true });
        });

        return () => {
            stopIdle();
            socket.close();
        };
    }, [platform, tokens, qc, router, meId]);

    return <RealtimeContext.Provider value={value}>{children}</RealtimeContext.Provider>;
}

export const useRealtime = () => useContext(RealtimeContext);
