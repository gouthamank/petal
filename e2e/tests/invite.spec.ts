import { expect, test } from '@playwright/test';
import { PROTOCOL, PROTOCOL_HEADER } from '@petal/protocol';
import { fill, strings } from '@petal/strings';
import { signUp, uniqueUsername, verificationLink } from './helpers';

const { auth, invite } = strings;

test('someone new signs up from an invite and lands back on it to join', async ({ browser }) => {
    const olive = await signUp(browser, 'Olive');
    await olive.page.getByRole('button', { name: new RegExp(strings.nav.switcher.action) }).click();
    await olive.page.getByRole('menuitem', { name: strings.nav.switcher.addServer }).click();
    await olive.page.getByText(strings.servers.createServer.create).click();
    await olive.page.getByLabel(strings.servers.createServer.name).fill('Garden');
    await olive.page.getByRole('button', { name: strings.common.create, exact: true }).click();
    await expect(olive.page.getByRole('heading', { name: 'general' })).toBeVisible();
    const serverId = olive.page.url().match(/servers\/([^/]+)/)![1]!;
    const res = await olive.page.request.post(`/api/servers/${serverId}/invites`, { data: {} });
    const { code } = (await res.json()) as { code: string };

    const context = await browser.newContext({
        extraHTTPHeaders: { [PROTOCOL_HEADER]: String(PROTOCOL) },
    });
    const page = await context.newPage();
    await page.goto(`/invite/${code}`);
    await expect(page.getByText(invite.online(1))).toBeVisible();
    await page.getByRole('button', { name: invite.createAccount }).click();

    const email = `wren-${Date.now()}@e2e.test`;
    await page.getByLabel(auth.fields.displayName).fill('Wren');
    await page.getByLabel(auth.username.label).fill(uniqueUsername('Wren'));
    await page.getByLabel(auth.fields.email).fill(email);
    await page.getByLabel(auth.fields.password, { exact: true }).fill('correct-horse');
    await page.getByRole('button', { name: auth.signUp.submit }).click();
    await expect(page.getByText(auth.verify.title)).toBeVisible();

    await page.goto(await verificationLink(email));
    await expect(page).toHaveURL(new RegExp(`/invite/${code}$`));
    await page.getByRole('button', { name: fill(invite.join, { server: 'Garden' }) }).click();
    await expect(page.getByRole('heading', { name: 'general' })).toBeVisible();
});
