import type { Platform } from '#app/platform/types';

// Keeps the Windows caption buttons in the theme's colours. The theme lives in variables and data
// attributes on <html>, which also change when the system switches between light and dark.
export function watchTitleBarColors(platform: Platform) {
    const set = platform.setTitleBarColors;
    if (!set) return;
    const root = document.documentElement;
    let last = '';
    const sync = () => {
        const style = getComputedStyle(root);
        const background = style.getPropertyValue('--petal-bg').trim();
        const symbols = style.getPropertyValue('--petal-fg').trim();
        const key = `${background} ${symbols}`;
        if (!background || !symbols || key === last) return;
        last = key;
        set({ background, symbols });
    };
    sync();
    new MutationObserver(sync).observe(root, {
        attributes: true,
        attributeFilter: ['style', 'data-theme', 'data-scheme', 'data-skin'],
    });
}
