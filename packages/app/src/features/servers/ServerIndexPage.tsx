import { Hash } from 'lucide-react';
import { can } from '@petal/protocol';
import { useServer } from './useServer';

export function ServerIndexPage() {
    const { server, role } = useServer();
    return (
        <div className="m-auto flex max-w-sm flex-col items-center gap-3 px-6 text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-accent-soft text-accent">
                <Hash size={22} />
            </span>
            <h1 className="text-lg font-semibold">{server.name} has no channels yet</h1>
            <p className="text-sm text-muted">
                {can(role, 'channel:manage')
                    ? 'Use the + next to Text channels to create one.'
                    : 'An admin needs to create a channel first.'}
            </p>
        </div>
    );
}
