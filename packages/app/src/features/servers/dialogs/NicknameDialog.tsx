import { useEffect, useState, type FormEvent } from 'react';
import type { Member } from '@petal/protocol';
import { strings } from '@petal/strings';
import { Button, Dialog, DialogFooter, Field, Input, Notice } from '@petal/ui';
import { upsertBy } from '#app/lib/channels';
import { errorMessage } from '#app/lib/errors';
import { keys } from '#app/lib/queries';
import { Content, rich } from '#app/lib/rich';
import { useServices } from '#app/lib/services';

const s = strings.servers.nickname;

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
            title={
                self ? s.titleSelf : rich(s.titleOther, { name: <Content>{member.name}</Content> })
            }
            description={self ? s.descriptionSelf : s.descriptionOther}
        >
            <form onSubmit={submit} className="flex flex-col gap-4">
                {error && <Notice tone="error">{error}</Notice>}
                <Field
                    label={s.label}
                    hint={rich(self ? s.hintSelf : s.hintOther, {
                        name: <Content>{member.name}</Content>,
                    })}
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
                        <Button variant="ghost" disabled={busy} onClick={() => void save('')}>
                            {s.reset}
                        </Button>
                    )}
                    <Button
                        type="submit"
                        variant="primary"
                        disabled={busy || nickname.trim() === (member.nickname ?? '')}
                    >
                        {strings.common.save}
                    </Button>
                </DialogFooter>
            </form>
        </Dialog>
    );
}
