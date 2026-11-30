import type { FastifyInstance } from 'fastify';
import {
    channelOverridesInput,
    createRoleInput,
    reorderRolesInput,
    updateRoleInput,
} from '@petal/protocol';
import type { Auth } from '#server/auth';
import { parseBody, requireUser } from '#server/http';
import type { RoleService } from '#server/services/roles';

interface Deps {
    auth: Auth;
    roles: RoleService;
    refresh(serverId: string): Promise<void>;
}

type ServerParams = { Params: { serverId: string } };
type RoleParams = { Params: { serverId: string; roleId: string } };
type ChannelParams = { Params: { channelId: string } };

export function registerRoleRoutes(http: FastifyInstance, { auth, roles, refresh }: Deps) {
    const user = (request: Parameters<typeof requireUser>[1]) => requireUser(auth, request);

    http.get<ServerParams>('/api/servers/:serverId/roles', async (request) =>
        roles.list(request.params.serverId, (await user(request)).id),
    );

    http.post<ServerParams>('/api/servers/:serverId/roles', async (request, reply) => {
        const me = await user(request);
        const { serverId } = request.params;
        const role = await roles.create(serverId, me.id, parseBody(createRoleInput, request.body));
        await refresh(serverId);
        return reply.status(201).send(role);
    });

    http.put<ServerParams>('/api/servers/:serverId/roles/order', async (request) => {
        const me = await user(request);
        const { serverId } = request.params;
        const list = await roles.reorder(
            serverId,
            me.id,
            parseBody(reorderRolesInput, request.body).roleIds,
        );
        await refresh(serverId);
        return list;
    });

    http.patch<RoleParams>('/api/servers/:serverId/roles/:roleId', async (request) => {
        const me = await user(request);
        const { serverId, roleId } = request.params;
        const role = await roles.update(
            serverId,
            roleId,
            me.id,
            parseBody(updateRoleInput, request.body),
        );
        await refresh(serverId);
        return role;
    });

    http.delete<RoleParams>('/api/servers/:serverId/roles/:roleId', async (request, reply) => {
        const me = await user(request);
        const { serverId, roleId } = request.params;
        await roles.remove(serverId, roleId, me.id);
        await refresh(serverId);
        return reply.status(204).send();
    });

    http.get<ChannelParams>('/api/channels/:channelId/overrides', async (request) =>
        roles.overrides(request.params.channelId, (await user(request)).id),
    );

    http.put<ChannelParams>('/api/channels/:channelId/overrides', async (request) => {
        const me = await user(request);
        const { serverId, overrides } = await roles.setOverrides(
            request.params.channelId,
            me.id,
            parseBody(channelOverridesInput, request.body).overrides,
        );
        await refresh(serverId);
        return overrides;
    });
}
