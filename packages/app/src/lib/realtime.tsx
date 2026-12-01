import { fill, strings } from '@petal/strings';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { useRouter } from '@tanstack/react-router';
import type { Member, ServerDetail, ServerSummary } from '@petal/protocol';
import { sortChannels, upsertBy } from './channels';
import { dmTitle, PROTOCOL, replaceMentions, type Dm, type Message } from '@petal/protocol';
import { ring, stopRinging } from './calls';
import { dmFor, dmKeys, noteDmMessage, removeDm, upsertDm } from './dms';
import { addSystemLine, noteNudge } from './ephemeral';
import { isIdle, watchIdle } from './idle';
import { notify } from './notify';
import { newerAvailable, requireUpgrade } from './upgrade';
import { prefs } from './prefs';
import { setPresence } from './presence';
import { applyReady, isSnapshotKey } from './snapshot';
import {
    isTimelineKey,
    markDeleted,
    refreshTimelines,
    setReactions,
    upsertMessage,
} from './messages';
import { noteMessage, serverIdForChannel } from './reads';
import { clearTyping, noteTyping } from './typing';
import {
    endVoice,
    moveVoice,
    restoreCall,
    syncModeration,
    voiceDisconnected,
    voiceReconnected,
} from '#app/voice/controller';
import { setParticipants, voice } from '#app/voice/store';
import { keys } from './queries';
import { useServices } from './services';
import { signOut } from './session';
import { createSocket, type PetalSocket } from './socket';
import { flash } from './status';
import { named } from '#app/lib/rich';
import { removeFriend, upsertFriend } from './friends';

export type ConnectionState = 'connecting' | 'online' | 'offline';

interface RealtimeValue {
    socket: PetalSocket | null;
    state: ConnectionState;
}

const RealtimeContext = createContext<RealtimeValue>({ socket: null, state: 'connecting' });

const s = strings.alerts;

export function RealtimeProvider({ meId, children }: { meId: string; children: ReactNode }) {
    const services = useServices();
    const { platform, tokens, api, queryClient: qc } = services;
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
            return dm ? dmTitle(dm, meId) : s.conversation;
        };

        const openChannel = (channelId: string, threadId?: string | null) => {
            const serverId = serverIdForChannel(qc, channelId);
            const search = threadId ? { thread: threadId } : {};
            if (serverId) {
                void router.navigate({
                    to: '/servers/$serverId/$channelId',
                    params: { serverId, channelId },
                    search,
                });
            } else {
                void router.navigate({ to: '/dm/$channelId', params: { channelId }, search });
            }
        };
        const openThread = () =>
            (router.state.location.search as { thread?: string }).thread ?? null;
        const preview = (message: Message) =>
            !prefs.get().notificationContent
                ? s.hiddenBody
                : (message.content
                      ? replaceMentions(
                            message.content,
                            (id) => `@${memberName(message.channelId, id, s.someone)}`,
                        )
                      : message.attachments.length
                        ? s.files(message.attachments.length)
                        : ''
                  ).slice(0, 140);

        const avatarFor = (channelId: string, userId: string | null) => {
            if (!userId) return null;
            const dmUser = dmFor(qc, channelId)?.participants.find((p) => p.userId === userId);
            const serverId = serverIdForChannel(qc, channelId);
            const member = serverId
                ? qc
                      .getQueryData<Member[]>(keys.members(serverId))
                      ?.find((m) => m.userId === userId)
                : undefined;
            return iconFrom(dmUser?.image ?? member?.image ?? null);
        };
        const iconFrom = (image: string | null) => {
            const url = api.assetUrl(image);
            return url ? new URL(url, location.href).href : null;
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
            return member?.name ?? fallback;
        };

        socket.on('ready', (ready) => {
            if (ready.minProtocol > PROTOCOL) {
                socket.disconnect();
                return requireUpgrade();
            }
            if (ready.protocol > PROTOCOL && !newerAvailable.get()) {
                newerAvailable.set(true);
                void platform.updates?.check();
            }
            applyReady(qc, ready);
            if (!connectedOnce) void restoreCall(socket);
            if (connectedOnce) {
                void qc.invalidateQueries({
                    predicate: (q) => !isSnapshotKey(q.queryKey) && !isTimelineKey(q.queryKey),
                });
                void refreshTimelines(api, qc);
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
            if (voice.get().channelId === channelId)
                syncModeration(list.find((p) => p.userId === meId));
            if (!list.length || list.some((p) => p.userId === meId)) stopRinging(channelId);
        });
        socket.on('presence', (entry) => {
            setPresence(entry);
            if (entry.userId === meId) void qc.invalidateQueries({ queryKey: keys.me });
        });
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
            if (call.userId === meId) return;
            ring(call);
            notify(platform, {
                title: fill(s.calling, { name: call.name }),
                body: s.callBody,
                tag: `call:${call.channelId}`,
                icon: avatarFor(call.channelId, call.userId),
                onClick: () => openChannel(call.channelId),
            });
        });
        socket.on('call:declined', ({ channelId, userId }) => {
            if (userId === meId) stopRinging(channelId);
            else flash(named(s.declined, { name: memberName(channelId, userId, s.someone) }));
        });
        socket.on('voice:ended', ({ reason }) => void endVoice(reason));
        socket.on('voice:moved', ({ channelId, serverId }) => {
            const viewing = params().channelId === voice.get().channelId;
            void moveVoice(socket, channelId, serverId);
            if (viewing)
                void router.navigate({
                    to: '/servers/$serverId/$channelId',
                    params: { serverId, channelId },
                });
        });
        let expired = false;
        const expire = () => {
            if (expired) return;
            expired = true;
            void signOut(services, router, 'expired');
        };
        const stopUnauthorized = api.onUnauthorized(expire);
        socket.on('connect_error', (err) => {
            if (err.message === 'UNAUTHORIZED') expire();
            else if (err.message === 'UPGRADE_REQUIRED') {
                socket.disconnect();
                requireUpgrade();
            } else setState('offline');
        });

        socket.on('friend:upserted', (friend) => upsertFriend(qc, friend));
        socket.on('friend:removed', ({ userId }) => removeFriend(qc, userId));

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
                if (reason !== 'left' && name)
                    flash(named(s.removed[reason], { server: name }), 'error');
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
            if (member.userId === meId)
                void qc.invalidateQueries({ queryKey: keys.server(serverId) });
        });

        socket.on('server:refresh', async ({ serverId }) => {
            await Promise.all([
                qc.invalidateQueries({ queryKey: keys.server(serverId) }),
                qc.invalidateQueries({ queryKey: keys.members(serverId) }),
            ]);
            const { serverId: here, channelId } = params();
            const channels = qc.getQueryData<ServerDetail>(keys.server(serverId))?.channels;
            if (
                here === serverId &&
                channelId &&
                channels &&
                !channels.some((c) => c.id === channelId)
            )
                void router.navigate({ to: '/servers/$serverId', params: { serverId } });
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
            if (!message.threadId) {
                noteMessage(qc, message.channelId, message.id, mine, mentionsMe);
            }
            if (message.authorId) clearTyping(message.channelId, message.authorId);
            const viewing =
                params().channelId === message.channelId &&
                (!message.threadId || openThread() === message.threadId);
            const known = message.threadId
                ? !!dmFor(qc, message.channelId)
                : noteDmMessage(qc, message, mine);
            if (!known && !serverIdForChannel(qc, message.channelId)) {
                void qc.invalidateQueries({ queryKey: dmKeys.list });
            }
            const seen = viewing && document.hasFocus();
            if (known && !mine && !quiet()) {
                const group = dmFor(qc, message.channelId)?.kind === 'group';
                if (!viewing) {
                    flash(
                        group
                            ? named(s.inConversation, {
                                  name: message.authorName,
                                  conversation: dmName(message.channelId),
                              })
                            : named(s.newMessage, { name: message.authorName }),
                    );
                }
                if (!seen) {
                    notify(platform, {
                        title: group
                            ? fill(s.inConversation, {
                                  name: message.authorName,
                                  conversation: dmName(message.channelId),
                              })
                            : message.authorName,
                        body: preview(message),
                        tag: message.channelId,
                        icon: iconFrom(message.authorImage),
                        onClick: () => openChannel(message.channelId, message.threadId),
                    });
                }
                return;
            }
            if (mentionsMe && !quiet()) {
                const serverId = serverIdForChannel(qc, message.channelId);
                const detail = serverId
                    ? qc.getQueryData<ServerDetail>(keys.server(serverId))
                    : undefined;
                const channel = detail?.channels.find((c) => c.id === message.channelId);
                const who = message.authorId
                    ? memberName(message.channelId, message.authorId, message.authorName)
                    : message.authorName;
                if (!viewing) {
                    flash(
                        channel
                            ? named(s.mentionedIn, { name: who, channel: channel.name })
                            : named(s.mentioned, { name: who }),
                    );
                }
                if (!seen) {
                    notify(platform, {
                        title: channel
                            ? fill(s.inChannel, {
                                  name: who,
                                  channel: channel.name,
                                  server: detail!.server.name,
                              })
                            : who,
                        body: preview(message),
                        tag: message.channelId,
                        icon: iconFrom(message.authorImage),
                        onClick: () => openChannel(message.channelId, message.threadId),
                    });
                }
            }
        });
        socket.on('message:updated', (message) => upsertMessage(qc, message));
        socket.on('message:deleted', ({ channelId, threadId, messageId }) =>
            markDeleted(qc, { channelId, threadId }, messageId),
        );
        socket.on('reaction:updated', ({ channelId, threadId, messageId, reactions }) =>
            setReactions(qc, { channelId, threadId }, messageId, reactions),
        );

        socket.on('typing', ({ channelId, userId, name }) => {
            if (userId !== meId) noteTyping(channelId, userId, memberName(channelId, userId, name));
        });
        socket.on('nudge', ({ channelId, userId, name: rawName }) => {
            const name = memberName(channelId, userId, rawName);
            addSystemLine(channelId, strings.chat.system.nudged, { name });
            if (quiet()) return;
            if (params().channelId === channelId) {
                noteNudge(channelId);
                platform.shakeWindow?.();
            } else if (serverIdForChannel(qc, channelId) || dmFor(qc, channelId)) {
                flash(named(s.nudged, { name }));
            }
            notify(platform, {
                title: fill(s.nudged, { name }),
                tag: `nudge:${channelId}`,
                icon: avatarFor(channelId, userId),
                onClick: () => openChannel(channelId),
            });
        });

        const goneOffline = () => setState('offline');
        const backOnline = () => {
            if (socket.connected) setState('online');
            else socket.connect();
        };
        window.addEventListener('offline', goneOffline);
        window.addEventListener('online', backOnline);

        const stopIdle = watchIdle(platform, (idle) => {
            if (socket.connected) void socket.emitWithAck('presence:idle', { idle });
        });
        socket.on('ready', () => {
            if (isIdle()) void socket.emitWithAck('presence:idle', { idle: true });
        });

        return () => {
            window.removeEventListener('offline', goneOffline);
            window.removeEventListener('online', backOnline);
            stopUnauthorized();
            stopIdle();
            socket.close();
        };
    }, [services, platform, tokens, api, qc, router, meId]);

    return <RealtimeContext.Provider value={value}>{children}</RealtimeContext.Provider>;
}

export const useRealtime = () => useContext(RealtimeContext);
