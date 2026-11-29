import { expect, test } from '@playwright/test';
import { signUp } from './helpers';

test('two people chat, thread, call in a voice channel and over a dm', async ({ browser }) => {
    const ada = await signUp(browser, 'Ada');
    const june = await signUp(browser, 'June');

    await ada.page.getByRole('button', { name: /Switch server/ }).click();
    await ada.page.getByRole('menuitem', { name: /add server/ }).click();
    await ada.page.getByText('create my own').click();
    await ada.page.getByLabel('server name').fill('Garden');
    await ada.page.getByRole('button', { name: /^\[?\s*create/ }).click();
    await expect(ada.page.getByRole('heading', { name: 'general' })).toBeVisible();
    const serverId = ada.page.url().match(/servers\/([^/]+)/)![1]!;
    const invite = await ada.page.request.post(`/api/servers/${serverId}/invites`, { data: {} });
    const { code } = (await invite.json()) as { code: string };

    await june.page.goto(`/invite/${code}`);
    await june.page.getByRole('button', { name: /join Garden/ }).click();
    await expect(june.page.getByRole('heading', { name: 'general' })).toBeVisible();

    await test.step('chat, react and thread', async () => {
        await ada.page
            .getByRole('textbox', { name: 'Message general' })
            .fill('what should we plant?');
        await ada.page.keyboard.press('Enter');
        const juneLog = june.page.getByRole('log', { name: 'Messages in general' });
        const line = juneLog.locator('[data-message-id]', { hasText: 'what should we plant?' });
        await expect(line).toBeVisible();

        await line.hover();
        await line.getByRole('button', { name: 'React' }).click();
        await june.page.getByRole('menuitem', { name: 'React 🌸' }).click();
        await expect(ada.page.getByRole('log').getByRole('button', { name: /🌸 1/ })).toBeVisible();

        await line.hover();
        await line.getByRole('button', { name: 'Reply in thread' }).click();
        const thread = june.page.getByRole('complementary', { name: 'Thread' });
        await thread.getByRole('textbox', { name: 'Reply in thread' }).fill('tomatoes');
        await june.page.keyboard.press('Enter');
        await expect(ada.page.getByRole('button', { name: /1 reply/ })).toBeVisible();
        await expect(ada.page.getByRole('log').getByText('tomatoes')).toHaveCount(0);
    });

    await test.step('voice channel call', async () => {
        await ada.page.getByRole('link', { name: /Lounge/ }).click();
        await expect(ada.page.getByRole('region', { name: 'Current call' })).toBeVisible();
        await june.page.getByRole('link', { name: /Lounge/ }).click();
        await june.page.getByRole('button', { name: /join ♪ Lounge/ }).click();
        for (const p of [ada, june]) {
            const bar = p.page.getByRole('region', { name: 'Current call' });
            await expect(bar.getByText(/2 in call/)).toBeVisible();
            await expect(p.page.getByText('Ada', { exact: false }).first()).toBeVisible();
            await expect(p.page.getByText(/June( \(you\))?$/).first()).toBeVisible();
        }
        await ada.page.getByRole('button', { name: /inspect/ }).click();
        const inspector = ada.page.getByRole('complementary', { name: 'WebRTC inspector' });
        await expect(inspector.getByText(/dtls connected/).first()).toBeVisible();
        await expect(inspector.getByText(/consumers [1-9]/)).toBeVisible();
        for (const p of [ada, june]) await p.page.getByRole('button', { name: /leave/ }).click();
    });

    await test.step('dm call rings and connects', async () => {
        await ada.page.getByRole('link', { name: /general/ }).click();
        const members = ada.page.getByRole('complementary', { name: 'Members' });
        await members.locator('div', { hasText: 'June' }).last().hover();
        await members.getByRole('button', { name: 'Actions for June' }).click();
        await ada.page.getByRole('menuitem', { name: /send message/ }).click();
        await expect(ada.page.getByRole('heading', { name: 'June' })).toBeVisible();
        await ada.page.getByRole('button', { name: /☏ call/ }).click();

        const ring = june.page.getByRole('alertdialog', { name: 'Ada is calling' });
        await expect(ring).toBeVisible();
        await ring.getByRole('button', { name: /accept/ }).click();
        for (const p of [ada, june]) await expect(p.page.getByText('direct call')).toBeVisible();
        await expect(june.page.getByRole('heading', { name: 'Ada' })).toBeVisible();
    });
});
