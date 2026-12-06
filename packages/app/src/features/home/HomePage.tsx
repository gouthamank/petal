import { Link } from '@tanstack/react-router';
import { useSuspenseQuery } from '@tanstack/react-query';
import { strings } from '@petal/strings';
import { Avatar, Box, Button, Kbd, PetalMark } from '@petal/ui';
import { openOverlay } from '#app/lib/overlays';
import { serversQuery } from '#app/lib/queries';
import { useServices } from '#app/lib/services';
import { useMe } from '#app/features/shell/useMe';
import { NO_KEYS, PHONE, useMediaQuery } from '#app/lib/media';
import { FriendsSection } from './FriendsSection';
import { keyLabel } from '#app/lib/keymap';
import { RootList } from './RootList';

const s = strings.home;

export function HomePage() {
    const { api } = useServices();
    const servers = useSuspenseQuery(serversQuery(api)).data;
    const me = useMe();
    const touch = useMediaQuery(NO_KEYS);
    const phone = useMediaQuery(PHONE);
    if (phone) return <RootList />;

    return (
        <main data-region="main" className="min-w-0 flex-1 overflow-y-auto">
            <div className="mx-auto flex max-w-[72ch] animate-rise flex-col gap-6 px-[2ch] py-10">
                <div className="font-mono leading-tight whitespace-pre text-accent" aria-hidden>
                    {'  '}
                    <PetalMark />
                    {'  '}
                    {s.wordmark}
                </div>
                <h1 className="sr-only">{s.title}</h1>
                <div className="flex flex-wrap gap-[3ch]">
                    <Button variant="primary" onClick={() => openOverlay('create-server')}>
                        {s.createServer}
                    </Button>
                    <Button onClick={() => openOverlay('join-server')}>{s.joinServer}</Button>
                </div>

                <FriendsSection />

                {servers.length > 0 && (
                    <Box title={s.yourServers}>
                        {servers.map((server) => (
                            <Link
                                key={server.id}
                                to="/servers/$serverId"
                                params={{ serverId: server.id }}
                                className="flex min-h-10 items-center gap-[1ch] px-[1ch] py-1 hover:bg-select"
                            >
                                <Avatar
                                    name={server.name}
                                    src={api.assetUrl(server.icon)}
                                    size={24}
                                />
                                <span className="petal-content truncate">{server.name}</span>
                                {server.ownerId === me.id && (
                                    <span className="ml-auto text-dim">{s.roles.owner}</span>
                                )}
                            </Link>
                        ))}
                    </Box>
                )}

                {!touch && (
                    <Box title={s.keys.title}>
                        <div className="grid grid-cols-[14ch_1fr] gap-x-[2ch]">
                            <Kbd>{keyLabel('palette')}</Kbd>
                            <span className="text-dim">{s.keys.jump}</span>
                            <Kbd>{keyLabel('channelPrev', 'channelNext')}</Kbd>
                            <span className="text-dim">{s.keys.channels}</span>
                            <Kbd>{keyLabel('help')}</Kbd>
                            <span className="text-dim">{s.keys.all}</span>
                        </div>
                    </Box>
                )}
            </div>
        </main>
    );
}
