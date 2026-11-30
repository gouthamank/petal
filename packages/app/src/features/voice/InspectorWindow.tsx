import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { strings } from '@petal/strings';
import { flash } from '#app/lib/status';
import { dockInspector, inspectorPopped } from '#app/voice/ui';
import { Inspector } from './Inspector';

const MIRRORED = ['data-theme', 'data-density', 'data-font', 'class', 'style'];

export function InspectorWindow() {
    const popped = inspectorPopped.use();
    const [container, setContainer] = useState<HTMLElement | null>(null);

    useEffect(() => {
        if (!popped) return;
        const child = window.open('', 'petal-inspector', 'popup,width=560,height=780');
        if (!child) {
            dockInspector();
            flash(strings.voice.inspector.popOutBlocked, 'error');
            return;
        }
        const doc = child.document;
        doc.head.replaceChildren(
            ...[...document.head.querySelectorAll('style, link[rel="stylesheet"]')].map((n) =>
                n.cloneNode(true),
            ),
        );
        doc.title = strings.voice.inspector.windowTitle;
        // Styles and theme live on the opener's document, so they are mirrored into the child.
        const sync = () => {
            for (const attr of MIRRORED) {
                const value = document.documentElement.getAttribute(attr);
                if (value === null) doc.documentElement.removeAttribute(attr);
                else doc.documentElement.setAttribute(attr, value);
            }
        };
        sync();
        const observer = new MutationObserver(sync);
        observer.observe(document.documentElement, { attributes: true });
        const root = doc.createElement('div');
        root.className = 'flex h-screen';
        doc.body.replaceChildren(root);
        setContainer(root);

        const closed = () => inspectorPopped.set(false);
        const closeChild = () => child.close();
        child.addEventListener('pagehide', closed);
        window.addEventListener('beforeunload', closeChild);
        return () => {
            observer.disconnect();
            child.removeEventListener('pagehide', closed);
            window.removeEventListener('beforeunload', closeChild);
            child.close();
            setContainer(null);
        };
    }, [popped]);

    return container ? createPortal(<Inspector popped />, container) : null;
}
