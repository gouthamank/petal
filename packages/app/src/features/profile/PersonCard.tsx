import type { ReactNode } from 'react';
import { strings } from '@petal/strings';
import { Avatar, cn, nameColor } from '@petal/ui';
import { presence, presenceOf } from '#app/lib/presence';
import { Content } from '#app/lib/rich';
import { useServices } from '#app/lib/services';
import { PresenceGlyph } from '#app/features/dms/PresenceGlyph';
import type { Person } from './UserName';

// The top of a person's sheet: avatar, name, @username, and what they're up to.
export function PersonCard({
    person,
    isMe,
    color,
    inCall,
}: {
    person: Person;
    isMe: boolean;
    color?: string;
    inCall?: ReactNode;
}) {
    const { api } = useServices();
    const { status, text } = presenceOf(presence.use(), person.userId);
    const tone = !color && nameColor(person.userId, isMe);
    return (
        <span className="flex items-center gap-[1.5ch] font-normal text-fg">
            <Avatar
                name={person.name}
                src={api.assetUrl(person.image)}
                size={52}
                className={cn('text-xl font-bold', !person.image && tone)}
            />
            <span className="min-w-0 leading-snug">
                <b
                    className={cn('petal-content block truncate', tone)}
                    style={color ? { color } : undefined}
                >
                    {person.name}
                </b>
                <span className="petal-content block truncate text-[0.9em] text-dim">
                    @{person.username}
                </span>
                <span className="block truncate text-[0.9em]">
                    <PresenceGlyph userId={person.userId} /> {strings.dms.status[status]}
                    {text && (
                        <>
                            {' · '}
                            <Content>{text}</Content>
                        </>
                    )}
                    {inCall && <span className="text-ok"> · {inCall}</span>}
                </span>
            </span>
        </span>
    );
}
