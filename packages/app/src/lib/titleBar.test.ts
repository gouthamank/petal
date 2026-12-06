import { waitFor } from '@testing-library/react';
import { platform } from '#app/test/fakes';
import { watchTitleBarColors } from './titleBar';

it('sends the theme colours for the caption buttons, and again only when they change', async () => {
    const root = document.documentElement;
    root.style.setProperty('--petal-bg', '#0e0f13');
    root.style.setProperty('--petal-fg', '#d9d9df');
    const setTitleBarColors = vi.fn();
    watchTitleBarColors({ ...platform, setTitleBarColors });
    expect(setTitleBarColors).toHaveBeenLastCalledWith({
        background: '#0e0f13',
        symbols: '#d9d9df',
    });

    root.dataset.density = 'compact';
    root.style.setProperty('--petal-bg', '#fbfaf6');
    root.style.setProperty('--petal-fg', '#23222a');
    await waitFor(() =>
        expect(setTitleBarColors).toHaveBeenLastCalledWith({
            background: '#fbfaf6',
            symbols: '#23222a',
        }),
    );
    root.dataset.scheme = 'light';
    await new Promise((r) => setTimeout(r, 0));
    expect(setTitleBarColors).toHaveBeenCalledTimes(2);
});

it('does nothing on platforms without caption buttons to colour', () => {
    expect(() => watchTitleBarColors(platform)).not.toThrow();
});
