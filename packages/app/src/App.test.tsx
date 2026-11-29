import { render, screen } from '@testing-library/react';
import { vi } from 'vitest';
import { Root } from './Root';

vi.mock('./lib/useServerStatus', () => ({
    useServerStatus: () => ({ state: 'online', version: '0.1.0', rttMs: 3 }),
}));

it('renders the platform kind and server status', () => {
    render(
        <Root platform={{ kind: 'desktop', serverUrl: '', os: 'mac', openExternal: () => {} }} />,
    );
    expect(screen.getByText('Running on desktop')).toBeInTheDocument();
    expect(screen.getByText(/Server v0\.1\.0/)).toBeInTheDocument();
});
