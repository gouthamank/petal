import { fill, strings } from '@petal/strings';
import type { ServerDetail } from '@petal/protocol';
import { dmFor, dmKeys, noteDmMessage } from '#app/lib/dms';
import { addSystemLine, noteNudge } from '#app/lib/ephemeral';
import { notify } from '#app/lib/notify';
import { markDeleted, setReactions, upsertMessage } from '#app/lib/messages';
import { noteMessage, serverIdForChannel } from '#app/lib/reads';
import { clearTyping, noteTyping } from '#app/lib/typing';
import { keys } from '#app/lib/queries';
import { flash } from '#app/lib/status';
import { named } from '#app/lib/rich';
import type { EventContext } from './context';

const s = strings.alerts;

export function registerMessageEvents(ctx: EventContext) {
    const {
        socket,
        qc,
        platform,
        meId,
        params,
        quiet,
        dmName,
        openChannel,
        openThread,
        preview,
        iconFrom,
        avatarFor,
        memberName,
    } = ctx;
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
}
