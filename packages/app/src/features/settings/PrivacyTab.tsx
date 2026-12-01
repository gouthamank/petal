import { strings } from '@petal/strings';
import { useQuery } from '@tanstack/react-query';
import {
    activityPolicies,
    dmPolicies,
    friendRequestPolicies,
    type Me,
    type Privacy,
} from '@petal/protocol';
import { Avatar, Button, Field, Select } from '@petal/ui';
import { errorMessage } from '#app/lib/errors';
import { blocksQuery, friendActions } from '#app/lib/friends';
import { meQuery } from '#app/lib/queries';
import { useServices } from '#app/lib/services';
import { flash } from '#app/lib/status';
import { useMe } from '#app/features/shell/useMe';
import { Section } from './Section';

const s = strings.settings;

export function PrivacyTab() {
    const { api, queryClient } = useServices();
    const me = useMe();
    const blocked = useQuery(blocksQuery(api)).data ?? [];
    const actions = friendActions(api, queryClient);
    const save = async (patch: Partial<Privacy>) => {
        try {
            const updated = await api.patch<Me>('/api/me/privacy', patch);
            queryClient.setQueryData(meQuery(api).queryKey, updated);
            flash(s.privacy.saved, 'success');
        } catch (err) {
            flash(errorMessage(err), 'error');
        }
    };
    const p = s.privacy;
    return (
        <>
            <Section title={p.title} className="flex flex-col gap-4">
                <Field label={p.dm} hint={p.dmHint}>
                    <Select
                        label={p.dm}
                        value={me.privacy.dmPolicy}
                        onValueChange={(dmPolicy) => void save({ dmPolicy })}
                        options={dmPolicies.map((value) => ({ value, label: p.dmOptions[value] }))}
                    />
                </Field>
                <Field label={p.requests}>
                    <Select
                        label={p.requests}
                        value={me.privacy.friendRequestPolicy}
                        onValueChange={(friendRequestPolicy) => void save({ friendRequestPolicy })}
                        options={friendRequestPolicies.map((value) => ({
                            value,
                            label: p.requestOptions[value],
                        }))}
                    />
                </Field>
                <Field label={p.activity} hint={p.activityHint}>
                    <Select
                        label={p.activity}
                        value={me.privacy.activityPolicy}
                        onValueChange={(activityPolicy) => void save({ activityPolicy })}
                        options={activityPolicies.map((value) => ({
                            value,
                            label: p.activityOptions[value],
                        }))}
                    />
                </Field>
            </Section>
            <Section title={p.blocked} className="flex flex-col gap-1">
                {blocked.length === 0 && <p className="text-dim">{p.noBlocked}</p>}
                {blocked.map((b) => (
                    <div key={b.userId} className="flex items-center gap-[1ch]">
                        <Avatar name={b.name} src={api.assetUrl(b.image)} size={20} />
                        <span className="petal-content truncate">{b.name}</span>
                        <span className="petal-content truncate text-dim">@{b.username}</span>
                        <Button
                            variant="ghost"
                            className="ml-auto"
                            onClick={() =>
                                void actions
                                    .unblock(b.userId)
                                    .catch((err: unknown) => flash(errorMessage(err), 'error'))
                            }
                        >
                            {p.unblock}
                        </Button>
                    </div>
                ))}
            </Section>
        </>
    );
}
