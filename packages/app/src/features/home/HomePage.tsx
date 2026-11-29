import { Link } from '@tanstack/react-router';
import { useSuspenseQuery } from '@tanstack/react-query';
import { Box, Button, Kbd } from '@petal/ui';
import { openOverlay } from '#app/lib/overlays';
import { serversQuery } from '#app/lib/queries';
import { useServices } from '#app/lib/services';
import { useMe } from '#app/features/shell/useMe';

export function HomePage() {
    const { api } = useServices();
    const me = useMe();
    const servers = useSuspenseQuery(serversQuery(api)).data;

    return (
        <main className="min-w-0 flex-1 overflow-y-auto">
            <div className="mx-auto flex max-w-[72ch] animate-rise flex-col gap-6 px-[2ch] py-10">
                <pre className="leading-tight text-accent" aria-hidden>
                    {`  ✿  petal`}
                </pre>
                <div>
                    <h1 className="font-bold">hi, {me.name}</h1>
                    <p className="text-dim">
                        {servers.length
                            ? 'pick a server on the left, or start something new.'
                            : 'create a server for your people, or join one with an invite.'}
                    </p>
                </div>
                <div className="flex flex-wrap gap-[3ch]">
                    <Button variant="primary" onClick={() => openOverlay('create-server')}>
                        create a server
                    </Button>
                    <Button onClick={() => openOverlay('join-server')}>join with an invite</Button>
                </div>

                {servers.length > 0 && (
                    <Box title="your servers">
                        {servers.map((s) => (
                            <Link
                                key={s.id}
                                to="/servers/$serverId"
                                params={{ serverId: s.id }}
                                className="group flex gap-[1ch] px-[1ch] hover:bg-select"
                            >
                                <span className="w-[1ch] text-accent opacity-0 group-hover:opacity-100">
                                    ›
                                </span>
                                <span className="truncate">{s.name}</span>
                                <span className="ml-auto text-dim">{s.role}</span>
                            </Link>
                        ))}
                    </Box>
                )}

                <Box title="keys">
                    <div className="grid grid-cols-[14ch_1fr] gap-x-[2ch]">
                        <Kbd>ctrl+k</Kbd>
                        <span className="text-dim">jump anywhere</span>
                        <Kbd>alt+↑↓</Kbd>
                        <span className="text-dim">move between channels</span>
                        <Kbd>?</Kbd>
                        <span className="text-dim">all shortcuts</span>
                    </div>
                </Box>
            </div>
        </main>
    );
}
