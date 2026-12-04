import { expect, test } from '@playwright/test';
import { PERM } from '@petal/protocol';
import { fill, plural, strings } from '@petal/strings';
import { signUp } from './helpers';

const { chat, dms, nav, servers, voice } = strings;

test('two people chat, thread, call in a voice channel and over a dm', async ({
    browser,
    browserName,
}) => {
    // Playwright's WebKit has no fake camera or mic.
    const media = browserName !== 'webkit';
    const ada = await signUp(browser, 'Ada');
    const june = await signUp(browser, 'June');

    await ada.page.getByRole('button', { name: new RegExp(nav.switcher.action) }).click();
    await ada.page.getByRole('menuitem', { name: nav.switcher.addServer }).click();
    await ada.page.getByText(servers.createServer.create).click();
    await ada.page.getByLabel(servers.createServer.name).fill('Garden');
    await ada.page.getByRole('button', { name: strings.common.create, exact: true }).click();
    await expect(ada.page.getByRole('heading', { name: 'general' })).toBeVisible();
    const serverId = ada.page.url().match(/servers\/([^/]+)/)![1]!;
    const invite = await ada.page.request.post(`/api/servers/${serverId}/invites`, { data: {} });
    const { code } = (await invite.json()) as { code: string };

    await june.page.goto(`/invite/${code}`);
    await june.page
        .getByRole('button', { name: fill(strings.invite.join, { server: 'Garden' }) })
        .click();
    await expect(june.page.getByRole('heading', { name: 'general' })).toBeVisible();

    await test.step('chat, react and thread', async () => {
        await ada.page
            .getByRole('textbox', { name: chat.composer.messageLabel('general') })
            .fill('what should we plant?');
        await ada.page.keyboard.press('Enter');
        const juneLog = june.page.getByRole('log', { name: chat.list.label('general') });
        const line = juneLog.locator('[data-message-id]', { hasText: 'what should we plant?' });
        await expect(line).toBeVisible();

        await line.hover();
        await line.getByRole('button', { name: chat.message.react }).click();
        await june.page.getByRole('menuitem', { name: chat.message.reactWith('🌸') }).click();
        await expect(ada.page.getByRole('log').getByRole('button', { name: /🌸 1/ })).toBeVisible();

        await line.hover();
        await line.getByRole('button', { name: chat.message.replyInThread }).click();
        const thread = june.page.getByRole('complementary', { name: chat.thread.label });
        await thread.getByRole('textbox', { name: chat.composer.replyInThread }).fill('tomatoes');
        await june.page.keyboard.press('Enter');
        await expect(
            ada.page.getByRole('button', { name: new RegExp(plural(1, chat.replies)) }),
        ).toBeVisible();
        await expect(ada.page.getByRole('log').getByText('tomatoes')).toHaveCount(0);
    });

    await test.step('voice channel call', async () => {
        if (!media) return;
        await ada.page.getByRole('link', { name: /Lounge/ }).click();
        await expect(ada.page.getByRole('region', { name: voice.bar.region })).toBeVisible();
        await june.page.getByRole('link', { name: /Lounge/ }).click();
        await june.page
            .getByRole('button', { name: fill(voice.stage.join, { channel: 'Lounge' }) })
            .click();
        for (const p of [ada, june]) {
            const bar = p.page.getByRole('region', { name: voice.bar.region });
            await expect(bar.getByText(voice.bar.inCall(2), { exact: false })).toBeVisible();
            await expect(p.page.getByText('Ada', { exact: false }).first()).toBeVisible();
            await expect(p.page.getByText(/June( \(you\))?$/).first()).toBeVisible();
        }
        await ada.page
            .getByRole('button', { name: fill(voice.stage.pin, { name: 'June' }) })
            .click({ force: true });
        await expect(
            ada.page.getByRole('radio', { name: new RegExp(voice.stage.layouts.speaker) }),
        ).toHaveAttribute('aria-checked', 'true');
        const strip = ada.page.getByLabel(voice.stage.participants);
        await expect(strip.getByText('Ada', { exact: false })).toBeVisible();
        await ada.page.keyboard.press('f');
        const full = ada.page.getByRole('dialog', { name: voice.stage.fullscreenLabel });
        await expect(full).toBeVisible();
        await full.getByRole('button', { name: voice.stage.exitFullscreen }).click();
        await expect(full).toHaveCount(0);
        await ada.page.getByRole('button', { name: voice.bar.inspect }).click();
        const inspector = ada.page.getByRole('complementary', { name: voice.inspector.title });
        await expect(inspector.getByText(/DTLS connected/).first()).toBeVisible();
        await expect(inspector.getByText(/Consumers [1-9]/)).toBeVisible();
        for (const p of [ada, june])
            await p.page.getByRole('button', { name: voice.bar.leave }).click();
    });

    await test.step('startup loads from the socket snapshot, not per-server requests', async () => {
        const requests: string[] = [];
        const track = (r: { url(): string }) => {
            const path = new URL(r.url()).pathname;
            if (path.startsWith('/api/')) requests.push(path);
        };
        ada.page.on('request', track);
        await ada.page.goto(`/servers/${serverId}`);
        await expect(ada.page.getByRole('navigation', { name: strings.nav.label })).toBeVisible();
        await expect(ada.page.getByRole('heading', { name: 'general' })).toBeVisible();
        ada.page.off('request', track);
        expect(requests.filter((p) => /^\/api\/(servers|dms|friends)/.test(p))).toEqual([
            `/api/servers/${serverId}/members`,
        ]);
    });

    await test.step('friend request by username, accepted from Home', async () => {
        await ada.page.goto('/');
        await ada.page.getByRole('button', { name: strings.friends.add }).click();
        const dialog = ada.page.getByRole('dialog', { name: strings.friends.addTitle });
        await dialog.getByLabel(strings.friends.username).fill(june.username);
        await dialog.getByRole('button', { name: strings.friends.send }).click();
        await expect(ada.page.getByText(strings.friends.outgoing, { exact: true })).toBeVisible();

        await june.page.goto('/');
        await expect(june.page.getByText(strings.friends.incoming, { exact: true })).toBeVisible();
        await june.page.getByRole('button', { name: strings.friends.accept }).click();
        await expect(june.page.getByText(`@${ada.username}`)).toBeVisible();
        await expect(ada.page.getByText(strings.friends.outgoing, { exact: true })).toHaveCount(0);
        await ada.page.goto(`/servers/${serverId}`);
    });

    await test.step('a hidden channel disappears and a read-only one locks the composer', async () => {
        const api = ada.page.request;
        const detail = await (await api.get(`/api/servers/${serverId}`)).json();
        const everyone = detail.roles.find((r: { everyone: boolean }) => r.everyone).id;
        const general = detail.channels.find((c: { name: string }) => c.name === 'general').id;
        const staff = await (
            await api.post(`/api/servers/${serverId}/channels`, {
                data: { type: 'text', name: 'staff' },
            })
        ).json();
        await june.page.goto(`/servers/${serverId}/${general}`);
        await expect(june.page.getByRole('link', { name: /staff/ })).toBeVisible();

        await api.put(`/api/channels/${staff.id}/overrides`, {
            data: {
                overrides: [{ roleId: everyone, allow: 0, deny: PERM.viewChannel }],
            },
        });
        await expect(june.page.getByRole('link', { name: /staff/ })).toHaveCount(0);

        await api.put(`/api/channels/${general}/overrides`, {
            data: {
                overrides: [{ roleId: everyone, allow: 0, deny: PERM.sendMessages }],
            },
        });
        await expect(
            june.page.getByRole('textbox', { name: chat.composer.messageLabel('general') }),
        ).toBeDisabled();
        await api.put(`/api/channels/${general}/overrides`, { data: { overrides: [] } });
    });

    await test.step('dm call rings and connects', async () => {
        if (!media) return;
        await ada.page.getByRole('link', { name: /general/ }).click();
        const members = ada.page.getByRole('complementary', { name: servers.members.title });
        await members.locator('div', { hasText: 'June' }).last().hover();
        await members.getByRole('button', { name: servers.members.actionsFor('June') }).click();
        await ada.page.getByRole('menuitem', { name: servers.members.sendMessage }).click();
        await expect(ada.page.getByRole('heading', { name: 'June' })).toBeVisible();
        await ada.page.getByRole('button', { name: dms.page.call }).click();

        const ring = june.page.getByRole('alertdialog', { name: dms.incoming.label('Ada') });
        await expect(ring).toBeVisible();
        await ring.getByRole('button', { name: dms.incoming.accept }).click();
        for (const p of [ada, june])
            await expect(p.page.getByText(voice.call.direct).first()).toBeVisible();
        await expect(june.page.getByRole('heading', { name: 'Ada' })).toBeVisible();
    });
});
