import { expect, type Browser, type Page } from '@playwright/test';

const MAILPIT = 'http://localhost:8025/api/v1';

interface MailSummary {
    ID: string;
}

async function verificationLink(email: string): Promise<string> {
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
    const context = await browser.newContext();
    const page = await context.newPage();
    const email = `${name.toLowerCase()}-${Date.now()}@e2e.test`;
    await page.goto('/sign-up');
    await page.getByLabel('display name').fill(name);
    await page.getByLabel('email').fill(email);
    await page.getByLabel('password').fill('correct-horse');
    await page.getByRole('button', { name: /create account/ }).click();
    await expect(page.getByText('check your inbox')).toBeVisible();
    await page.goto(await verificationLink(email));
    await expect(page.getByRole('heading', { name: `hi, ${name}` })).toBeVisible();
    return { page, name };
}

export const status = (page: Page) => page.getByRole('contentinfo', { name: 'Status' });
