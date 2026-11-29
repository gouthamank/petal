import { prefs, updatePrefs } from './prefs';

afterEach(() => updatePrefs({ theme: 'system', density: 'cozy', font: 'bundled', vimKeys: false }));

it('applies theme, density and font to the document and persists them', () => {
    updatePrefs({ theme: 'paper', density: 'compact', font: 'system' });
    const root = document.documentElement;
    expect(root.dataset).toMatchObject({ theme: 'paper', density: 'compact', font: 'system' });
    expect(JSON.parse(localStorage.getItem('petal.prefs')!)).toMatchObject({ theme: 'paper' });
    expect(prefs.get().density).toBe('compact');
});

it('follows the OS when the theme is system', () => {
    updatePrefs({ theme: 'ink' });
    updatePrefs({ theme: 'system' });
    expect(document.documentElement.dataset.theme).toBeUndefined();
});
