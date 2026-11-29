import { useEffect, useState, type FormEvent } from 'react';
import type { Member } from '@petal/protocol';
import { Button, Dialog, DialogFooter, Field, Input, Notice } from '@petal/ui';
import { upsertBy } from '../../../lib/channels';
import { errorMessage } from '../../../lib/errors';
import { keys } from '../../../lib/queries';
import { useServices } from '../../../lib/services';

export function NicknameDialog({
    open,
    onOpenChange,
    serverId,
    member,
    self,
}: {
    open: boolean;
    onOpenChange(open: boolean): void;
    serverId: string;
    member: Pick<Member, 'userId' | 'name' | 'nickname'>;
    self: boolean;
}) {
    const { api, queryClient } = useServices();
    const [nickname, setNickname] = useState(member.nickname ?? '');
    const [error, setError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);

    useEffect(() => {
        if (open) {
            setNickname(member.nickname ?? '');
            setError(null);
        }
    }, [open, member.nickname]);

    const save = async (value: string) => {
        setBusy(true);
        setError(null);
        try {
            const updated = await api.patch<Member>(
                `/api/servers/${serverId}/members/${self ? 'me' : member.userId}`,
                { nickname: value },
            );
            queryClient.setQueryData<Member[]>(keys.members(serverId), (list) =>
                list ? upsertBy(list, updated, (m) => m.userId) : list,
            );
            onOpenChange(false);
        } catch (err) {
            setError(errorMessage(err));
        } finally {
            setBusy(false);
        }
    };

    const submit = (e: FormEvent) => {
        e.preventDefault();
        void save(nickname);
    };

    return (
        <Dialog
            open={open}
            onOpenChange={onOpenChange}
            title={self ? 'Server profile' : `Nickname for ${member.name}`}
            description={
                self ? 'Your nickname is only shown in this server.' : 'Only shown in this server.'
            }
        >
            <form onSubmit={submit} className="flex flex-col gap-4">
                {error && <Notice tone="error">{error}</Notice>}
                <Field
                    label="Nickname"
                    hint={`Leave empty to show ${self ? 'your' : 'their'} name, ${member.name}`}
                >
                    <Input
                        autoFocus
                        maxLength={32}
                        value={nickname}
                        placeholder={member.name}
                        onChange={(e) => setNickname(e.target.value)}
                    />
                </Field>
                <DialogFooter>
                    {member.nickname && (
                        <Button
                            type="button"
                            variant="ghost"
                            disabled={busy}
                            onClick={() => void save('')}
                        >
                            Reset
                        </Button>
                    )}
                    <Button
                        type="submit"
                        disabled={busy || nickname.trim() === (member.nickname ?? '')}
                    >
                        Save
                    </Button>
                </DialogFooter>
            </form>
        </Dialog>
    );
}
