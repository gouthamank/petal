import { renderHook, act } from '@testing-library/react';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import type { ReactNode } from 'react';

vi.mock('@/socket', () => import('@/test/mockSocket'));

// Import after the mock is registered
const getSocket = () => import('@/test/mockSocket').then((m) => m.default);

// Nav state now lives in the URL, so the hook must be rendered under a
// router with the same route shapes the real app registers in index.tsx.
function makeWrapper(initialPath: string) {
  return function Wrapper({ children }: { children: ReactNode }) {
    return (
      <MemoryRouter initialEntries={[initialPath]}>
        <Routes>
          <Route path="/channels/:textChannelId/voice/:voiceChannelId" element={children} />
          <Route path="/channels/:textChannelId" element={children} />
        </Routes>
      </MemoryRouter>
    );
  };
}

describe('useChannels', () => {
  let socket: Awaited<ReturnType<typeof getSocket>>;

  beforeEach(async () => {
    socket = await getSocket();
    socket._reset();
  });

  async function renderChannels(initialPath = '/channels/general') {
    const { useChannels } = await import('@/hooks/useChannels');
    return renderHook(() => useChannels(), { wrapper: makeWrapper(initialPath) });
  }

  const DEFINITIONS = {
    textChannels: [
      { id: 'general', name: 'general' },
      { id: 'random', name: 'random' },
    ],
    voiceChannels: [
      { id: 'lounge', name: 'Lounge' },
      { id: 'gaming', name: 'Gaming' },
    ],
  };

  it('populates textChannels + voiceChannels on channel-definitions', async () => {
    const { result } = await renderChannels();

    act(() => socket._trigger('channel-definitions', DEFINITIONS));

    expect(result.current.textChannels).toEqual(DEFINITIONS.textChannels);
    expect(result.current.voiceChannels).toEqual(DEFINITIONS.voiceChannels);
  });

  it('derives activeTextChannelId from the URL', async () => {
    const { result } = await renderChannels('/channels/random');

    expect(result.current.activeTextChannelId).toBe('random');
  });

  it('updates voiceMembers on channel-list-state', async () => {
    const { result } = await renderChannels();
    const snapshot = { lounge: ['Alice', 'Bob'], gaming: [] };

    act(() => socket._trigger('channel-list-state', snapshot));

    expect(result.current.voiceMembers).toEqual(snapshot);
  });

  it('switchTextChannel navigates to the new text channel', async () => {
    const { result } = await renderChannels('/channels/general');

    act(() => result.current.switchTextChannel('random'));

    expect(result.current.activeTextChannelId).toBe('random');
  });

  it('joinVoiceChannel navigates to the voice sub-route, keeping the text channel', async () => {
    const { result } = await renderChannels('/channels/general');

    act(() => result.current.joinVoiceChannel('lounge'));

    expect(result.current.activeVoiceChannelId).toBe('lounge');
    expect(result.current.activeTextChannelId).toBe('general');
  });

  it('leaveVoiceChannel navigates back to the text-only route', async () => {
    const { result } = await renderChannels('/channels/general/voice/lounge');

    act(() => result.current.leaveVoiceChannel());

    expect(result.current.activeVoiceChannelId).toBeNull();
    expect(result.current.activeTextChannelId).toBe('general');
  });

  it('channel-list-state updates reflect live membership changes', async () => {
    const { result } = await renderChannels();

    act(() => socket._trigger('channel-list-state', { lounge: ['Alice'], gaming: [] }));
    expect(result.current.voiceMembers.lounge).toEqual(['Alice']);

    act(() => socket._trigger('channel-list-state', { lounge: ['Alice', 'Bob'], gaming: [] }));
    expect(result.current.voiceMembers.lounge).toEqual(['Alice', 'Bob']);
  });
});
