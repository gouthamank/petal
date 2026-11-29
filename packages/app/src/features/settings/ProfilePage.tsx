import { useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { useRouter } from '@tanstack/react-router';
import { AVATAR_MAX_BYTES, AVATAR_TYPES, type Me } from '@petal/protocol';
import { Avatar, Button, Card, Field, Input, Notice } from '@petal/ui';
import { errorMessage } from '../../lib/errors';
import { meQuery } from '../../lib/queries';
import { signOut } from '../../lib/session';
import { useServices } from '../../lib/services';
import { useMe } from '../shell/useMe';

export function ProfilePage() {
    const services = useServices();
    const { api, queryClient } = services;
    const router = useRouter();
    const me = useMe();
    const fileInput = useRef<HTMLInputElement>(null);
    const [name, setName] = useState(me.name);
    const [message, setMessage] = useState<{ tone: 'success' | 'error'; text: string } | null>(
        null,
    );
    const [busy, setBusy] = useState(false);

    const save = (updated: Me, text: string) => {
        queryClient.setQueryData(meQuery(api).queryKey, updated);
        setMessage({ tone: 'success', text });
    };

    const submitName = async (e: FormEvent) => {
        e.preventDefault();
        setBusy(true);
        try {
            save(await api.patch<Me>('/api/me', { name }), 'Display name saved.');
        } catch (err) {
            setMessage({ tone: 'error', text: errorMessage(err) });
        } finally {
            setBusy(false);
        }
    };

    const uploadAvatar = async (e: ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        e.target.value = '';
        if (!file) return;
        if (file.size > AVATAR_MAX_BYTES) {
            setMessage({ tone: 'error', text: 'Avatar must be 2 MB or smaller.' });
            return;
        }
        const form = new FormData();
        form.append('file', file);
        setBusy(true);
        try {
            save(await api.post<Me>('/api/me/avatar', form), 'Avatar updated.');
        } catch (err) {
            setMessage({ tone: 'error', text: errorMessage(err) });
        } finally {
            setBusy(false);
        }
    };

    return (
        <div className="mx-auto flex max-w-xl flex-col gap-6 px-6 py-12">
            <h1 className="text-2xl font-semibold tracking-tight">Profile</h1>
            {message && <Notice tone={message.tone}>{message.text}</Notice>}
            <Card className="flex flex-col gap-6">
                <div className="flex items-center gap-4">
                    <Avatar name={me.name} src={api.assetUrl(me.image)} size={64} />
                    <div className="flex flex-col gap-1">
                        <Button
                            variant="quiet"
                            onClick={() => fileInput.current?.click()}
                            disabled={busy}
                        >
                            Change avatar
                        </Button>
                        <span className="text-xs text-muted">
                            PNG, JPEG, WebP or GIF, up to 2 MB
                        </span>
                    </div>
                    <input
                        ref={fileInput}
                        type="file"
                        accept={AVATAR_TYPES.join(',')}
                        className="hidden"
                        onChange={(e) => void uploadAvatar(e)}
                    />
                </div>
                <form onSubmit={submitName} className="flex items-end gap-3">
                    <div className="flex-1">
                        <Field label="Display name">
                            <Input
                                required
                                maxLength={32}
                                value={name}
                                onChange={(e) => setName(e.target.value)}
                            />
                        </Field>
                    </div>
                    <Button type="submit" disabled={busy || name.trim() === me.name}>
                        Save
                    </Button>
                </form>
                <Field label="Email">
                    <Input value={me.email} readOnly disabled />
                </Field>
            </Card>
            <div>
                <Button variant="ghost" onClick={() => void signOut(services, router)}>
                    Sign out
                </Button>
            </div>
        </div>
    );
}
