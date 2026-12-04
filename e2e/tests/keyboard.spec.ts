import { expect, test } from '@playwright/test';
import { fill, plural, strings } from '@petal/strings';
import { signUp } from './helpers';

const { chat, nav, servers } = strings;

test('sends, reacts, replies and threads with the keyboard only', async ({ browser }) => {
    const ada = await signUp(browser, 'Ada');
    const june = await signUp(browser, 'June');

    // Setting up the server isn't under test; everything after it is keys only.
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

    const adaLog = ada.page.getByRole('log', { name: chat.list.label('general') });
    const juneLog = june.page.getByRole('log', { name: chat.list.label('general') });
    const juneBox = june.page.getByRole('textbox', { name: chat.composer.messageLabel('general') });

    await test.step('i focuses the composer and Enter sends', async () => {
        await ada.page.locator('body').press('i');
        await ada.page.keyboard.type('what should we plant?');
        await ada.page.keyboard.press('Enter');
        await expect(juneLog.getByText('what should we plant?')).toBeVisible();
    });

    // The reply below quotes the question, so the original is the first match.
    const question = juneLog
        .locator('[data-message-id]', { hasText: 'what should we plant?' })
        .first();

    await test.step('Shift+F6 reaches the message and + reacts', async () => {
        await june.page.locator('body').press('i');
        await june.page.keyboard.press('Shift+F6');
        await expect(question).toBeFocused();
        await june.page.keyboard.press('+');
        await expect(
            june.page.getByRole('menuitem', { name: chat.message.reactWith('👍') }),
        ).toBeFocused();
        await june.page.keyboard.press('Enter');
        await expect(adaLog.getByRole('button', { name: /👍 1/ })).toBeVisible();
        await expect(question).toBeFocused();
    });

    await test.step('R replies from the composer', async () => {
        await june.page.keyboard.press('r');
        await expect(juneBox).toBeFocused();
        await june.page.keyboard.type('tomatoes');
        await june.page.keyboard.press('Enter');
        await expect(adaLog.getByText('tomatoes')).toBeVisible();
    });

    await test.step('T opens the thread in its reply box', async () => {
        await june.page.keyboard.press('Shift+F6');
        await june.page.keyboard.press('ArrowUp');
        await expect(question).toBeFocused();
        await june.page.keyboard.press('t');
        const thread = june.page.getByRole('complementary', { name: chat.thread.label });
        await expect(
            thread.getByRole('textbox', { name: chat.composer.replyInThread }),
        ).toBeFocused();
        await june.page.keyboard.type('basil');
        await june.page.keyboard.press('Enter');
        await expect(
            ada.page.getByRole('button', { name: new RegExp(plural(1, chat.replies)) }),
        ).toBeVisible();

        await june.page.keyboard.press('Escape');
        await june.page.keyboard.press('Escape');
        await expect(thread).toHaveCount(0);
        await expect(question).toBeFocused();
    });
});
