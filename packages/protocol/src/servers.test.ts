import { describe, expect, it } from 'vitest';
import { can, createChannelInput, normalizeChannelName, outranks, parseInviteCode } from './index';

describe('channel names', () => {
    it('slugs text channels and keeps voice names readable', () => {
        expect(normalizeChannelName('text', '  General Chat!! ')).toBe('general-chat');
        expect(normalizeChannelName('text', 'café  talk')).toBe('café-talk');
        expect(normalizeChannelName('voice', '  Late   Night ')).toBe('Late Night');
    });

    it('rejects names that normalize to nothing', () => {
        expect(createChannelInput.safeParse({ type: 'text', name: '!!!' }).success).toBe(false);
    });
});

describe('invite codes', () => {
    it('accepts raw codes and links', () => {
        expect(parseInviteCode('aB3dE9')).toBe('aB3dE9');
        expect(parseInviteCode('https://petal.app/invite/aB3dE9')).toBe('aB3dE9');
        expect(parseInviteCode('petal://invite/aB3dE9/')).toBe('aB3dE9');
        expect(parseInviteCode('not a code')).toBeNull();
    });
});

describe('permissions', () => {
    it('gates actions by role', () => {
        expect(can('member', 'channel:manage')).toBe(false);
        expect(can('admin', 'channel:manage')).toBe(true);
        expect(can('admin', 'server:delete')).toBe(false);
        expect(can('member', 'invite:create')).toBe(true);
        expect(can(null, 'invite:create')).toBe(false);
    });

    it('ranks roles', () => {
        expect(outranks('owner', 'admin')).toBe(true);
        expect(outranks('admin', 'admin')).toBe(false);
    });
});
