import { devices, expect, test, type Page } from '@playwright/test';
import { fill, strings } from '@petal/strings';
import { signUp } from './helpers';

const phone = devices['Pixel 7'];

async function createServer(page: Page, name: string) {
    await page.getByRole('button', { name: strings.nav.switcher.addServer }).click();
    await page.getByText(strings.servers.createServer.create).click();
    await page.getByLabel(strings.servers.createServer.name).fill(name);
    await page.getByRole('button', { name: strings.common.create, exact: true }).click();
    // Phones land on the server's channel list, one level above a channel.
    await expect(page.getByRole('heading', { name })).toBeVisible();
}

test('steps through the stacked screens and back a level at a time', async ({ browser }) => {
    const ada = await signUp(browser, 'Ada', phone);
    const page = ada.page;
    await createServer(page, 'Garden');

    await page.getByRole('link', { name: /general/ }).click();
    await expect(page.getByRole('heading', { name: 'general' })).toBeVisible();
    await page.getByRole('button', { name: strings.shell.back('Garden') }).click();
    await expect(page.getByRole('heading', { name: 'Garden' })).toBeVisible();
    await page
        .getByRole('button', { name: strings.shell.back(strings.home.phone.tabs.servers) })
        .click();
    await expect(page.getByRole('link', { name: /Garden/ })).toBeVisible();
});

test('opens settings as a list, a section, and a dropdown as a bottom sheet', async ({
    browser,
}) => {
    const ada = await signUp(browser, 'Ada', phone);
    const page = ada.page;
    await page
        .getByRole('button', { name: new RegExp(ada.name) })
        .first()
        .click();
    await page.getByRole('tab', { name: strings.settings.tabs.appearance }).click();
    await page.getByRole('combobox', { name: strings.settings.text.font }).click();
    const sheet = page.getByRole('dialog', { name: strings.settings.text.font });
    await expect(sheet).toBeVisible();
    // A sheet joins Radix's layer stack an effect after it appears, and Esc in that gap goes nowhere.
    // Its opening slide ends well after that, and it's what a person waits for too.
    await expect.poll(() => sheet.evaluate((el) => el.getAnimations().length)).toBe(0);
    await page.keyboard.press('Escape');
    await expect(sheet).toHaveCount(0);
    await page.getByRole('button', { name: strings.settings.back }).click();
    await expect(page.getByRole('tab', { name: strings.settings.tabs.appearance })).toBeVisible();
});

test('opens a message sheet on long-press', async ({ browser }) => {
    const ada = await signUp(browser, 'Ada', phone);
    const page = ada.page;
    await createServer(page, 'Garden');
    await page.getByRole('link', { name: /general/ }).click();
    const box = page.getByRole('textbox', { name: strings.chat.composer.messageLabel('general') });
    await box.fill('what should we plant?');
    await page.getByRole('button', { name: strings.chat.composer.send }).click();
    const line = page.locator('[data-message-id]', { hasText: 'what should we plant?' });
    await expect(line).toBeVisible();
    await line.click({ button: 'right' });
    const sheet = page.getByRole('dialog', { name: /Ada/ });
    await expect(
        sheet.getByRole('menuitem', { name: strings.chat.message.reply, exact: true }),
    ).toBeVisible();
    await expect(sheet.getByRole('menuitem', { name: strings.chat.message.copy })).toBeVisible();
});

test('shrinks the call bar away from the call and opens the call from it', async ({ browser }) => {
    const ada = await signUp(browser, 'Ada', phone);
    const page = ada.page;
    await createServer(page, 'Garden');
    await page.getByRole('link', { name: /Lounge/ }).click();
    await page
        .getByRole('button', { name: fill(strings.voice.stage.join, { channel: 'Lounge' }) })
        .click();
    const bar = page.getByRole('region', { name: strings.voice.bar.region });
    await expect(bar.getByRole('button', { name: strings.voice.bar.leave })).toBeVisible();

    await page.getByRole('button', { name: strings.shell.back('Garden') }).click();
    const open = bar.getByRole('button', { name: strings.voice.bar.open('Lounge') });
    await expect(open).toBeVisible();
    await open.click();
    await expect(page.getByRole('heading', { name: 'Lounge' })).toBeVisible();
    await bar.getByRole('button', { name: strings.voice.bar.leave }).click();
    await expect(bar).toHaveCount(0);
});
