import { describe, expect, it } from 'vitest';
import {
    ALL_PERMISSIONS,
    channelPermissions,
    DEFAULT_EVERYONE,
    grant,
    has,
    PERM,
    serverPermissions,
    topPosition,
    type RoleLike,
} from './permissions';

const everyone: RoleLike = {
    id: 'everyone',
    position: 0,
    permissions: DEFAULT_EVERYONE,
    everyone: true,
};
const mods: RoleLike = {
    id: 'mods',
    position: 2,
    permissions: grant(['manageMessages', 'kickMembers']),
    everyone: false,
};
const admins: RoleLike = {
    id: 'admins',
    position: 3,
    permissions: PERM.administrator,
    everyone: false,
};
const band: RoleLike = { id: 'band', position: 1, permissions: 0, everyone: false };
const roles = [everyone, mods, admins, band];
const base = { userId: 'u', ownerId: 'owner', roles };

describe('server permissions', () => {
    it('gives the owner and administrators everything', () => {
        expect(serverPermissions({ ...base, userId: 'owner', memberRoleIds: [] })).toBe(
            ALL_PERMISSIONS,
        );
        expect(serverPermissions({ ...base, memberRoleIds: ['admins'] })).toBe(ALL_PERMISSIONS);
    });

    it('adds role permissions on top of @everyone', () => {
        const p = serverPermissions({ ...base, memberRoleIds: ['mods'] });
        expect(has(p, 'sendMessages')).toBe(true);
        expect(has(p, 'kickMembers')).toBe(true);
        expect(has(p, 'manageRoles')).toBe(false);
    });
});

describe('channel permissions', () => {
    const readOnly = [{ roleId: 'everyone', allow: 0, deny: PERM.sendMessages }];

    it("applies an @everyone override, then the member's role overrides", () => {
        expect(
            has(
                channelPermissions({ ...base, memberRoleIds: [], overrides: readOnly }),
                'sendMessages',
            ),
        ).toBe(false);
        const modsCanTalk = [...readOnly, { roleId: 'mods', allow: PERM.sendMessages, deny: 0 }];
        expect(
            has(
                channelPermissions({ ...base, memberRoleIds: ['mods'], overrides: modsCanTalk }),
                'sendMessages',
            ),
        ).toBe(true);
    });

    it('lets a role allow win over another role deny at the same level', () => {
        const mixed = [
            { roleId: 'band', allow: 0, deny: PERM.speak },
            { roleId: 'mods', allow: PERM.speak, deny: 0 },
        ];
        expect(
            has(
                channelPermissions({ ...base, memberRoleIds: ['band', 'mods'], overrides: mixed }),
                'speak',
            ),
        ).toBe(true);
    });

    it('hides the channel entirely without view, and never lets overrides touch server-wide permissions', () => {
        const hidden = [
            { roleId: 'everyone', allow: 0, deny: PERM.viewChannel },
            {
                roleId: 'band',
                allow: PERM.viewChannel | PERM.manageRoles,
                deny: 0,
            },
        ];
        expect(channelPermissions({ ...base, memberRoleIds: [], overrides: hidden })).toBe(0);
        const p = channelPermissions({ ...base, memberRoleIds: ['band'], overrides: hidden });
        expect(has(p, 'viewChannel')).toBe(true);
        expect(has(p, 'manageRoles')).toBe(false);
        expect(channelPermissions({ ...base, memberRoleIds: ['admins'], overrides: hidden })).toBe(
            ALL_PERMISSIONS,
        );
    });
});

it('ranks members by their highest role, with the owner above everyone', () => {
    expect(topPosition('u', 'owner', roles, ['band', 'mods'])).toBe(2);
    expect(topPosition('u', 'owner', roles, [])).toBe(0);
    expect(topPosition('owner', 'owner', roles, [])).toBe(Number.POSITIVE_INFINITY);
});
