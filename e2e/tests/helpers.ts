import { expect, type Browser, type Page } from '@playwright/test';
import { PROTOCOL, PROTOCOL_HEADER } from '@petal/protocol';
import { strings } from '@petal/strings';

const a = strings.auth;

const MAILPIT = 'http://localhost:8025/api/v1';

interface MailSummary {
    ID: string;
}

export async function verificationLink(email: string): Promise<string> {
    for (let i = 0; i < 50; i++) {
        const res = await fetch(`${MAILPIT}/search?query=${encodeURIComponent(`to:"${email}"`)}`);
        const { messages } = (await res.json()) as { messages: MailSummary[] };
        if (messages[0]) {
            const mail = (await (await fetch(`${MAILPIT}/message/${messages[0].ID}`)).json()) as {
                Text: string;
            };
            const link = mail.Text.match(/https?:\/\/\S+/)?.[0];
            if (link) return link;
        }
        await new Promise((r) => setTimeout(r, 200));
    }
    throw new Error(`No verification mail for ${email}`);
}

export interface Person {
    page: Page;
    name: string;
}

export async function signUp(browser: Browser, name: string): Promise<Person> {
    // The test calls the API directly too, and the server refuses requests without a protocol.
    const context = await browser.newContext({
        extraHTTPHeaders: { [PROTOCOL_HEADER]: String(PROTOCOL) },
    });
    const page = await context.newPage();
    const email = `${name.toLowerCase()}-${Date.now()}@e2e.test`;
    await page.goto('/sign-up');
    await page.getByLabel(a.fields.displayName).fill(name);
    await page.getByLabel(a.fields.email).fill(email);
    await page.getByLabel(a.fields.password, { exact: true }).fill('correct-horse');
    await page.getByRole('button', { name: a.signUp.submit }).click();
    await expect(page.getByText(a.verify.title)).toBeVisible();
    await page.goto(await verificationLink(email));
    await expect(page.getByRole('heading', { name: strings.home.title })).toBeAttached();
    return { page, name };
}

export const status = (page: Page) =>
    page.getByRole('contentinfo', { name: strings.shell.status.label });
