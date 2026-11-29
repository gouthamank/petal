import nodemailer from 'nodemailer';

export interface Mail {
    to: string;
    subject: string;
    text: string;
    html: string;
}

export interface Mailer {
    send(mail: Mail): Promise<void>;
}

export function createSmtpMailer(url: string, from: string): Mailer {
    const transport = nodemailer.createTransport(url);
    return {
        async send(mail) {
            await transport.sendMail({ from, ...mail });
        },
    };
}

const escape = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export function actionMail(
    to: string,
    subject: string,
    intro: string,
    action: string,
    url: string,
): Mail {
    return {
        to,
        subject,
        text: `${intro}\n\n${action}: ${url}\n`,
        html: `<p>${escape(intro)}</p><p><a href="${escape(url)}">${escape(action)}</a></p>`,
    };
}
