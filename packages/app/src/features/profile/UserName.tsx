import { createContext, useContext, type ReactNode } from 'react';
import { useRouter } from '@tanstack/react-router';
import { fill, strings } from '@petal/strings';
import { Avatar, Button, cn, nameColor, Popover, PopoverContent, PopoverTrigger } from '@petal/ui';
import { presence, presenceOf } from '#app/lib/presence';
import { useServices } from '#app/lib/services';
import { openDm } from '#app/features/dms/openDm';
import { PresenceGlyph } from '#app/features/dms/PresenceGlyph';
import { useMe } from '#app/features/shell/useMe';

const s = strings.profile;

export interface Person {
    userId: string;
    name: string;
    username: string;
    image: string | null;
    nickname?: string | null;
}

const PeopleContext = createContext<Person[]>([]);

export function PeopleProvider({ people, children }: { people: Person[]; children: ReactNode }) {
    return <PeopleContext.Provider value={people}>{children}</PeopleContext.Provider>;
}

export function usePerson(userId: string | null | undefined): Person | undefined {
    const people = useContext(PeopleContext);
    return userId ? people.find((p) => p.userId === userId) : undefined;
}

export function UserName({
    userId,
    children,
    className,
    title,
}: {
    userId: string | null | undefined;
    children: ReactNode;
    className?: string;
    title?: string;
}) {
    const person = usePerson(userId);
    if (!person) {
        return (
            <span className={cn('petal-content', className)} title={title}>
                {children}
            </span>
        );
    }
    return (
        <Popover>
            <PopoverTrigger asChild>
                <button
                    type="button"
                    title={title}
                    className={cn(
                        'petal-content cursor-pointer text-left outline-none hover:underline focus-visible:underline',
                        className,
                    )}
                >
                    {children}
                </button>
            </PopoverTrigger>
            <PopoverContent label={fill(s.label, { name: person.nickname ?? person.name })}>
                <ProfileCard person={person} />
            </PopoverContent>
        </Popover>
    );
}

function ProfileCard({ person }: { person: Person }) {
    const services = useServices();
    const router = useRouter();
    const me = useMe();
    const online = presence.use();
    const status = presenceOf(online, person.userId);
    const isMe = person.userId === me.id;
    const shown = person.nickname ?? person.name;
    return (
        <div className="flex w-[30ch] flex-col gap-2">
            <div className="flex items-center gap-[1.5ch]">
                <Avatar
                    name={shown}
                    src={services.api.assetUrl(person.image)}
                    size={48}
                    className={cn(
                        'text-xl font-bold',
                        !person.image && nameColor(person.userId, isMe),
                    )}
                />
                <div className="min-w-0">
                    <b
                        className={cn(
                            'block truncate petal-content',
                            nameColor(person.userId, isMe),
                        )}
                    >
                        {shown}
                    </b>
                    <span className="block truncate text-dim petal-content">
                        @{person.username}
                    </span>
                    {person.nickname && (
                        <span className="block truncate text-dim petal-content">{person.name}</span>
                    )}
                </div>
            </div>
            <div className="flex items-center gap-[1ch]">
                <PresenceGlyph userId={person.userId} />
                <span className="text-dim">{s.status[status.status]}</span>
                {status.text && <span className="truncate petal-content">· {status.text}</span>}
            </div>
            {!isMe && (
                <Button
                    variant="primary"
                    onClick={() => void openDm(services, router, [person.userId])}
                >
                    {s.message}
                </Button>
            )}
        </div>
    );
}
