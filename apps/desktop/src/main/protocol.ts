import { net, protocol } from 'electron';
import { isAbsolute, join, normalize, relative } from 'node:path';
import { pathToFileURL } from 'node:url';
import { APP_HOST, APP_SCHEME } from '#desktop/shared';

export const appUrl = `${APP_SCHEME}://${APP_HOST}/index.html`;

export function registerAppScheme(): void {
    protocol.registerSchemesAsPrivileged([
        {
            scheme: APP_SCHEME,
            privileges: {
                standard: true,
                secure: true,
                supportFetchAPI: true,
                corsEnabled: true,
                stream: true,
            },
        },
    ]);
}

export function serveRenderer(root: string): void {
    const notFound = () => new Response('Not found', { status: 404 });
    protocol.handle(APP_SCHEME, async (request) => {
        const url = new URL(request.url);
        if (url.host !== APP_HOST) return notFound();
        const path = decodeURIComponent(url.pathname);
        const file = normalize(join(root, path === '/' ? 'index.html' : path));
        const rel = relative(root, file);
        if (!rel || rel.startsWith('..') || isAbsolute(rel)) return notFound();
        return net.fetch(pathToFileURL(file).toString()).catch(notFound);
    });
}
