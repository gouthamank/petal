import { useState } from 'react';
import { useNavigate } from '@tanstack/react-router';
import type { ServerSummary } from '@petal/protocol';
import { strings } from '@petal/strings';
import { Button, Dialog, DialogFooter, Notice } from '@petal/ui';
import { errorMessage } from '#app/lib/errors';
import { keys } from '#app/lib/queries';
import { Content, named, rich } from '#app/lib/rich';
import { useServices } from '#app/lib/services';
import { flash } from '#app/lib/status';
import { useServer } from '#app/features/servers/useServer';

const s = strings.servers.leave;

export function LeaveServerDialog({
    open,
    onOpenChange,
}: {
    open: boolean;
    onOpenChange(open: boolean): void;
}) {
    const { api, queryClient } = useServices();
    const { server } = useServer();
    const navigate = useNavigate();
    const [error, setError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);

    const leave = async () => {
        setBusy(true);
        try {
            await api.post(`/api/servers/${server.id}/leave`);
            queryClient.setQueryData<ServerSummary[]>(keys.servers, (list) =>
                list?.filter((s) => s.id !== server.id),
            );
            onOpenChange(false);
            await navigate({ to: '/' });
            queryClient.removeQueries({ queryKey: keys.server(server.id) });
            flash(named(s.left, { name: server.name }));
        } catch (err) {
            setError(errorMessage(err));
            setBusy(false);
        }
    };

    return (
        <Dialog
            open={open}
            onOpenChange={onOpenChange}
            title={rich(s.title, { server: <Content>{server.name}</Content> })}
            description={s.description}
        >
            {error && <Notice tone="error">{error}</Notice>}
            <DialogFooter>
                <Button variant="ghost" onClick={() => onOpenChange(false)}>
                    {strings.common.cancel}
                </Button>
                <Button variant="danger" disabled={busy} onClick={() => void leave()}>
                    {s.confirm}
                </Button>
            </DialogFooter>
        </Dialog>
    );
}
