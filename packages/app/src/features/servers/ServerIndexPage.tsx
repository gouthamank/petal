import { can } from '@petal/protocol';
import { useServer } from './useServer';

export function ServerIndexPage() {
    const { server, role } = useServer();
    return (
        <div className="m-auto flex max-w-[52ch] animate-rise flex-col gap-1 px-[2ch] text-center">
            <p className="text-dim">── {server.name} has no channels yet ──</p>
            <p>
                {can(role, 'channel:manage')
                    ? 'use + next to "text" in the sidebar to create one.'
                    : 'an admin needs to create a channel first.'}
            </p>
        </div>
    );
}
