import { createContext, useContext, useState, type ReactNode } from 'react';
import { useRouter } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { fill, strings } from '@petal/strings';
import { Avatar, Button, cn, nameColor, Popover, PopoverContent, PopoverTrigger } from '@petal/ui';
import { errorMessage } from '#app/lib/errors';
import { blocksQuery, friendActions, friendsQuery } from '#app/lib/friends';
import { presence, presenceOf } from '#app/lib/presence';
import { useServices } from '#app/lib/services';
import { named } from '#app/lib/rich';
import { flash } from '#app/lib/status';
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
                <>
                    <Button
                        variant="primary"
                        onClick={() => void openDm(services, router, [person.userId])}
                    >
                        {s.message}
                    </Button>
                    <FriendButtons person={person} />
                </>
            )}
        </div>
    );
}

function FriendButtons({ person }: { person: Person }) {
    const { api, queryClient } = useServices();
    const friend = useQuery(friendsQuery(api)).data?.find((f) => f.user.userId === person.userId);
    const blocked = useQuery(blocksQuery(api)).data?.some((b) => b.userId === person.userId);
    const [confirming, setConfirming] = useState(false);
    const actions = friendActions(api, queryClient);
    const f = strings.friends;
    const run = (fn: () => Promise<unknown>) => () =>
        void fn().catch((err: unknown) => flash(errorMessage(err), 'error'));

    if (blocked) {
        return (
            <div className="flex flex-col gap-1">
                <p className="text-dim">{f.youBlocked}</p>
                <Button onClick={run(() => actions.unblock(person.userId))}>{f.unblock}</Button>
            </div>
        );
    }
    if (confirming) {
        return (
            <div className="flex flex-col gap-1">
                <p>{named(f.blockConfirm, { username: `@${person.username}` })}</p>
                <div className="flex justify-end gap-[1ch]">
                    <Button variant="ghost" onClick={() => setConfirming(false)}>
                        {strings.common.cancel}
                    </Button>
                    <Button
                        variant="danger"
                        onClick={run(async () => {
                            await actions.block(person.userId);
                            setConfirming(false);
                        })}
                    >
                        {f.block}
                    </Button>
                </div>
            </div>
        );
    }
    return (
        <div className="flex flex-wrap items-center justify-between gap-[1ch]">
            <div className="flex flex-wrap gap-[1ch]">
                {!friend ? (
                    <Button onClick={run(() => actions.request(person.username))}>{f.add}</Button>
                ) : friend.status === 'incoming' ? (
                    <>
                        <Button onClick={run(() => actions.accept(person.userId))}>
                            {f.accept}
                        </Button>
                        <Button variant="ghost" onClick={run(() => actions.remove(person.userId))}>
                            {f.decline}
                        </Button>
                    </>
                ) : friend.status === 'outgoing' ? (
                    <Button variant="ghost" onClick={run(() => actions.remove(person.userId))}>
                        {f.outgoing} · {f.cancel}
                    </Button>
                ) : (
                    <Button variant="ghost" onClick={run(() => actions.remove(person.userId))}>
                        {f.remove}
                    </Button>
                )}
            </div>
            <Button variant="ghost" onClick={() => setConfirming(true)}>
                {f.block}
            </Button>
        </div>
    );
}
