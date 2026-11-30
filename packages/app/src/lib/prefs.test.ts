import { afterEach, vi } from 'vitest';
import { prefs, updatePrefs } from './prefs';

afterEach(() =>
    updatePrefs({
        themeMode: 'system',
        darkTheme: 'ink',
        lightTheme: 'paper',
        density: 'cozy',
        font: 'jetbrains',
        vimKeys: false,
    }),
);

it('applies the chosen theme as variables, plus density and font, and persists them', () => {
    updatePrefs({ themeMode: 'light', lightTheme: 'sakura', density: 'compact', font: 'system' });
    const root = document.documentElement;
    expect(root.dataset).toMatchObject({
        theme: 'sakura',
        scheme: 'light',
        density: 'compact',
        font: 'system',
    });
    expect(root.style.getPropertyValue('--petal-bg')).toBe('#fdf6f7');
    expect(JSON.parse(localStorage.getItem('petal.prefs')!)).toMatchObject({
        themeMode: 'light',
        lightTheme: 'sakura',
    });
    expect(prefs.get().density).toBe('compact');

    updatePrefs({ themeMode: 'dark', darkTheme: 'moss' });
    expect(root.dataset.theme).toBe('moss');
    expect(root.style.getPropertyValue('--petal-bg')).toBe('#0e1310');
});

it('offers five themes for each scheme', async () => {
    const { themes } = await import('./themes');
    expect(themes.filter((t) => t.scheme === 'dark')).toHaveLength(5);
    expect(themes.filter((t) => t.scheme === 'light').map((t) => t.id)).toContain('matcha');
    expect(themes.filter((t) => t.scheme === 'light')).toHaveLength(5);
});

it('turns on the crt glow only for amber', () => {
    updatePrefs({ themeMode: 'dark', darkTheme: 'amber' });
    expect(document.documentElement.hasAttribute('data-glow')).toBe(true);
    expect(document.documentElement.style.getPropertyValue('--petal-fg')).toBe('#ffb000');
    updatePrefs({ darkTheme: 'ink' });
    expect(document.documentElement.hasAttribute('data-glow')).toBe(false);
});

it('follows the OS scheme in system mode', () => {
    updatePrefs({ themeMode: 'system', darkTheme: 'dusk', lightTheme: 'mist' });
    expect(['dusk', 'mist']).toContain(document.documentElement.dataset.theme);
});

it('migrates old theme and density choices', async () => {
    localStorage.setItem('petal.prefs', JSON.stringify({ density: 'compact', theme: 'ink' }));
    vi.resetModules();
    let next = (await import('./prefs')).prefs.get();
    expect(next).toMatchObject({ density: 'dense', themeMode: 'dark', darkTheme: 'ink' });
    expect(next).not.toHaveProperty('theme');

    localStorage.setItem('petal.prefs', JSON.stringify({ theme: 'paper', v: 2 }));
    vi.resetModules();
    next = (await import('./prefs')).prefs.get();
    expect(next.themeMode).toBe('light');

    localStorage.setItem('petal.prefs', JSON.stringify({ font: 'bundled', v: 3 }));
    vi.resetModules();
    expect((await import('./prefs')).prefs.get().font).toBe('jetbrains');

    localStorage.setItem('petal.prefs', JSON.stringify({ density: 'compact', v: 3 }));
    vi.resetModules();
    expect((await import('./prefs')).prefs.get().density).toBe('compact');
    localStorage.removeItem('petal.prefs');
});
