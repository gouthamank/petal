import { strings } from '@petal/strings';

const s = strings.auth.handoff;

const escape = (text: string) => text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

const PETAL = 'M0 -9 L-7.5 -24 L-3.5 -34 L0 -30 L3.5 -34 L7.5 -24 Z';
const bloom = `<svg viewBox="-36 -36 72 82" width="40" height="46" aria-hidden="true">${[
    0, 72, 144, 216, 288,
]
    .map((a) => `<path d="${PETAL}" transform="rotate(${a})" fill="var(--accent)"/>`)
    .join('')}<rect x="-20" y="38.5" width="40" height="7" rx="1.5" fill="var(--fg)"/></svg>`;

function page(title: string, body: string, script = ''): string {
    return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Petal</title>
<style>
:root { --bg: #fbfaf6; --fg: #23222a; --dim: #6e6c62; --line: #d6d2c4; --accent: #c0386e; color-scheme: light dark; }
@media (prefers-color-scheme: dark) { :root { --bg: #0e0f13; --fg: #d9d9df; --dim: #8a8a94; --line: #2a2c3a; --accent: #f08aa8; } }
body { margin: 0; min-height: 100vh; display: grid; place-items: center; background: var(--bg); color: var(--fg);
       font: 15px/1.5 ui-monospace, 'SF Mono', Menlo, Consolas, monospace; }
main { max-width: 34rem; padding: 2rem; display: grid; gap: 0.75rem; justify-items: start; }
h1 { font-size: 1.1rem; margin: 0.5rem 0 0; }
p { margin: 0; }
.dim { color: var(--dim); }
.actions { display: flex; flex-wrap: wrap; gap: 1.5rem; margin-top: 0.75rem; align-items: center; }
a { color: var(--accent); text-decoration: none; }
a:hover, a:focus-visible { text-decoration: underline; }
.primary { font-weight: 700; }
</style>
</head>
<body><main>${bloom}<h1>${escape(title)}</h1>${body}</main>${script}</body>
</html>`;
}

// Opens the app once (which is what makes the browser ask), then waits for a choice: no timer,
// since a permission prompt can stay up for as long as the person likes.
export function handoffPage(handoff: string, appUrl: string): string {
    const open = `/api/desktop/open?h=${encodeURIComponent(handoff)}`;
    const status = `/api/desktop/handoff/${encodeURIComponent(handoff)}`;
    return page(
        s.title,
        `<p id="status">${escape(s.opening)}</p>
<p class="dim" id="hint">${escape(s.allow)}</p>
<div class="actions" id="actions">
<a class="primary" href="${escape(open)}">[ ${escape(s.open)} ]</a>
<a href="${escape(appUrl)}">${escape(s.browser)}</a>
</div>`,
        `<script>
location.href = ${JSON.stringify(open)};
const poll = async () => {
    try {
        const res = await fetch(${JSON.stringify(status)});
        if (res.ok && (await res.json()).done) {
            document.getElementById('status').textContent = ${JSON.stringify(s.signedIn)};
            document.getElementById('hint').remove();
            document.getElementById('actions').remove();
            return;
        }
    } catch {}
    setTimeout(poll, 2000);
};
setTimeout(poll, 2000);
</script>`,
    );
}

export function handoffFailedPage(appUrl: string): string {
    return page(
        s.failedTitle,
        `<p class="dim">${escape(s.failed)}</p>
<div class="actions"><a class="primary" href="${escape(`${appUrl}/sign-in`)}">[ ${escape(s.signInBrowser)} ]</a></div>`,
    );
}
