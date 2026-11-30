import { useState, type FormEvent } from 'react';
import { strings } from '@petal/strings';
import { Button, Dialog, DialogFooter, Field, Input } from '@petal/ui';
import { errorMessage } from '#app/lib/errors';
import { friendActions } from '#app/lib/friends';
import { named } from '#app/lib/rich';
import { useServices } from '#app/lib/services';
import { flash } from '#app/lib/status';

const s = strings.friends;

export function AddFriendDialog({
    open,
    onOpenChange,
}: {
    open: boolean;
    onOpenChange(open: boolean): void;
}) {
    const { api, queryClient } = useServices();
    const [username, setUsername] = useState('');
    const [error, setError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);

    const close = (next: boolean) => {
        onOpenChange(next);
        if (!next) {
            setUsername('');
            setError(null);
        }
    };

    const submit = async (e: FormEvent) => {
        e.preventDefault();
        setBusy(true);
        setError(null);
        try {
            const friend = await friendActions(api, queryClient).request(username.trim());
            flash(
                friend.status === 'friend'
                    ? named(s.nowFriends, { name: friend.user.name })
                    : named(s.sent, { username: friend.user.username }),
                'success',
            );
            close(false);
        } catch (err) {
            setError(errorMessage(err));
        } finally {
            setBusy(false);
        }
    };

    return (
        <Dialog open={open} onOpenChange={close} title={s.addTitle} description={s.addDescription}>
            <form onSubmit={submit} className="flex flex-col gap-4">
                <Field label={s.username} error={error}>
                    <Input
                        autoFocus
                        required
                        autoCapitalize="none"
                        spellCheck={false}
                        maxLength={40}
                        adornment="@"
                        value={username}
                        onChange={(e) => setUsername(e.target.value.replace(/^@+/, ''))}
                    />
                </Field>
                <DialogFooter>
                    <Button variant="ghost" onClick={() => close(false)}>
                        {strings.common.cancel}
                    </Button>
                    <Button type="submit" variant="primary" disabled={busy || !username.trim()}>
                        {s.send}
                    </Button>
                </DialogFooter>
            </form>
        </Dialog>
    );
}
