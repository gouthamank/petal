import type { Dm } from '@petal/protocol';
import type { AppRouter } from '#app/router';
import { upsertDm } from '#app/lib/dms';
import { errorMessage } from '#app/lib/errors';
import type { Services } from '#app/lib/services';
import { flash } from '#app/lib/status';

export async function openDm(
    { api, queryClient }: Services,
    router: AppRouter,
    userIds: string[],
    name?: string,
): Promise<boolean> {
    try {
        const dm = await api.post<Dm>('/api/dms', { userIds, ...(name ? { name } : {}) });
        upsertDm(queryClient, dm);
        await router.navigate({ to: '/dm/$channelId', params: { channelId: dm.id } });
        return true;
    } catch (err) {
        flash(errorMessage(err), 'error');
        return false;
    }
}
