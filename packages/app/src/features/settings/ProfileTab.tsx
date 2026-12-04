import { strings } from '@petal/strings';
import { useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { useRouter } from '@tanstack/react-router';
import { AVATAR_MAX_BYTES, AVATAR_TYPES, type Me } from '@petal/protocol';
import { Avatar, Button, Field, Input, Notice, Spinner } from '@petal/ui';
import { errorMessage } from '#app/lib/errors';
import { meQuery } from '#app/lib/queries';
import { signOut } from '#app/lib/session';
import { useServices } from '#app/lib/services';
import { flash } from '#app/lib/status';
import { useMe } from '#app/features/shell/useMe';
import { UsernameField, useUsernameCheck } from '#app/features/auth/UsernameField';
import { Section } from './Section';
import { PHONE, useMediaQuery } from '#app/lib/media';

const s = strings.settings;

export function ProfileTab() {
    // Phones sign out from the bottom of the you screen instead.
    const phone = useMediaQuery(PHONE);
    return (
        <>
            <ProfileBox />
            {!phone && <AccountBox />}
        </>
    );
}

function ProfileBox() {
    const { api, queryClient } = useServices();
    const me = useMe();
    const fileInput = useRef<HTMLInputElement>(null);
    const [name, setName] = useState(me.name);
    const [error, setError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const phone = useMediaQuery(PHONE);

    const save = (updated: Me, text: string) => {
        queryClient.setQueryData(meQuery(api).queryKey, updated);
        flash(text, 'success');
    };

    const run = async (fn: () => Promise<Me>, text: string) => {
        setBusy(true);
        setError(null);
        try {
            save(await fn(), text);
        } catch (err) {
            setError(errorMessage(err));
        } finally {
            setBusy(false);
        }
    };

    const submitName = (e: FormEvent) => {
        e.preventDefault();
        void run(() => api.patch<Me>('/api/me', { name }), s.profile.nameSaved);
    };

    const uploadAvatar = (e: ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        e.target.value = '';
        if (!file) return;
        if (file.size > AVATAR_MAX_BYTES) {
            setError(s.profile.avatarTooBig);
            return;
        }
        const form = new FormData();
        form.append('file', file);
        void run(() => api.post<Me>('/api/me/avatar', form), s.profile.avatarUpdated);
    };

    return (
        <Section title={s.profile.title} className="flex flex-col gap-4">
            {error && <Notice tone="error">{error}</Notice>}
            <div className="flex items-center gap-[2ch]">
                <Avatar name={me.name} src={api.assetUrl(me.image)} size={48} />
                <div className="flex flex-col items-start gap-1">
                    <Button onClick={() => fileInput.current?.click()} disabled={busy}>
                        {s.profile.changeAvatar}
                    </Button>
                    <span className="text-dim">{s.profile.avatarRules}</span>
                </div>
                {busy && <Spinner />}
                <input
                    ref={fileInput}
                    type="file"
                    accept={AVATAR_TYPES.join(',')}
                    className="hidden"
                    onChange={uploadAvatar}
                />
            </div>
            <form onSubmit={submitName}>
                <Field
                    label={s.profile.displayName}
                    aside={
                        !phone && (
                            <Button
                                type="submit"
                                variant="primary"
                                disabled={busy || name.trim() === me.name}
                            >
                                {s.profile.save}
                            </Button>
                        )
                    }
                >
                    <Input
                        required
                        maxLength={32}
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                    />
                </Field>
                {phone && name.trim() !== me.name && (
                    <Button type="submit" variant="primary" disabled={busy} className="mt-2">
                        {s.profile.save}
                    </Button>
                )}
            </form>
            <UsernameForm />
            <Field label={s.profile.email}>
                <Input value={me.email} readOnly disabled />
            </Field>
        </Section>
    );
}

function UsernameForm() {
    const { api, queryClient } = useServices();
    const me = useMe();
    const [username, setUsername] = useState(me.username);
    const [error, setError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const state = useUsernameCheck(username, me.username);
    const phone = useMediaQuery(PHONE);
    const changed = username.trim().toLowerCase() !== me.username;

    const submit = async (e: FormEvent) => {
        e.preventDefault();
        setBusy(true);
        setError(null);
        try {
            const updated = await api.patch<Me>('/api/me', { username: username.trim() });
            queryClient.setQueryData(meQuery(api).queryKey, updated);
            setUsername(updated.username);
            flash(s.profile.usernameSaved, 'success');
        } catch (err) {
            setError(errorMessage(err));
        } finally {
            setBusy(false);
        }
    };

    return (
        <form onSubmit={submit} className="flex flex-col gap-1">
            <UsernameField
                value={username}
                onChange={setUsername}
                state={state}
                hint={s.profile.usernameCooldown}
                aside={
                    !phone && (
                        <Button
                            type="submit"
                            variant="primary"
                            disabled={busy || !changed || state === 'taken' || state === 'invalid'}
                        >
                            {s.profile.save}
                        </Button>
                    )
                }
            />
            {phone && changed && (
                <Button
                    type="submit"
                    variant="primary"
                    disabled={busy || state === 'taken' || state === 'invalid'}
                    className="mt-1"
                >
                    {s.profile.save}
                </Button>
            )}
            {error && <Notice tone="error">{error}</Notice>}
        </form>
    );
}

function AccountBox() {
    const services = useServices();
    const router = useRouter();
    return (
        <Section title={s.account.title}>
            <Button variant="danger" onClick={() => void signOut(services, router)}>
                {s.account.signOut}
            </Button>
        </Section>
    );
}
