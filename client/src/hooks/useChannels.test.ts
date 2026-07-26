import { renderHook, act } from '@testing-library/react';
import { describe, it, expect, beforeEach, vi } from 'vitest';

vi.mock('@/socket', () => import('@/test/mockSocket'));

// Import after the mock is registered
const getSocket = () => import('@/test/mockSocket').then((m) => m.default);

describe('useChannels', () => {
  let socket: Awaited<ReturnType<typeof getSocket>>;

  beforeEach(async () => {
    socket = await getSocket();
    socket._reset();
  });

  async function renderChannels() {
    const { useChannels } = await import('@/hooks/useChannels');
    return renderHook(() => useChannels());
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

  it('defaults activeTextChannelId to the first text channel', async () => {
    const { result } = await renderChannels();

    act(() => socket._trigger('channel-definitions', DEFINITIONS));

    expect(result.current.activeTextChannelId).toBe('general');
  });

  it('updates voiceMembers on channel-list-state', async () => {
    const { result } = await renderChannels();
    const snapshot = { lounge: ['Alice', 'Bob'], gaming: [] };

    act(() => socket._trigger('channel-list-state', snapshot));

    expect(result.current.voiceMembers).toEqual(snapshot);
  });

  it('switchTextChannel updates activeTextChannelId', async () => {
    const { result } = await renderChannels();

    act(() => socket._trigger('channel-definitions', DEFINITIONS));
    act(() => result.current.switchTextChannel('random'));

    expect(result.current.activeTextChannelId).toBe('random');
  });

  it('joinVoiceChannel sets activeVoiceChannelId', async () => {
    const { result } = await renderChannels();

    act(() => result.current.joinVoiceChannel('lounge'));

    expect(result.current.activeVoiceChannelId).toBe('lounge');
  });

  it('leaveVoiceChannel clears activeVoiceChannelId', async () => {
    const { result } = await renderChannels();

    act(() => result.current.joinVoiceChannel('lounge'));
    act(() => result.current.leaveVoiceChannel());

    expect(result.current.activeVoiceChannelId).toBeNull();
  });

  it('channel-list-state updates reflect live membership changes', async () => {
    const { result } = await renderChannels();

    act(() => socket._trigger('channel-list-state', { lounge: ['Alice'], gaming: [] }));
    expect(result.current.voiceMembers.lounge).toEqual(['Alice']);

    act(() => socket._trigger('channel-list-state', { lounge: ['Alice', 'Bob'], gaming: [] }));
    expect(result.current.voiceMembers.lounge).toEqual(['Alice', 'Bob']);
  });
});
