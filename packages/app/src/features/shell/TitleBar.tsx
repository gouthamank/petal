import { useEffect, useState } from 'react';
import { strings } from '@petal/strings';
import { PetalMark } from '@petal/ui';

interface WindowControlsOverlay extends EventTarget {
    visible: boolean;
}

// Not in TypeScript's DOM lib yet.
const overlay = () =>
    (navigator as Navigator & { windowControlsOverlay?: WindowControlsOverlay })
        .windowControlsOverlay;

export function TitleBar() {
    const [visible, setVisible] = useState(() => overlay()?.visible ?? false);

    useEffect(() => {
        const o = overlay();
        if (!o) return;
        const update = () => setVisible(o.visible);
        o.addEventListener('geometrychange', update);
        return () => o.removeEventListener('geometrychange', update);
    }, []);

    if (!visible) return null;
    return (
        <div className="petal-titlebar drag-region h-[env(titlebar-area-height)] shrink-0 border-b border-line text-center leading-[env(titlebar-area-height)] text-dim select-none">
            <PetalMark /> {strings.shell.appName}
        </div>
    );
}
