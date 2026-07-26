import { renderHook, act } from '@testing-library/react';
import { describe, it, expect, beforeEach, vi } from 'vitest';

vi.mock('@/socket', () => import('@/test/mockSocket'));
vi.mock('@/audio/denoiseAudio', () => ({
  createDenoisedStream: vi.fn().mockRejectedValue(new Error('not available in tests')),
}));

const getSocket = () => import('@/test/mockSocket').then((m) => m.default);

describe('useVoiceChannel — sendMessage', () => {
  let socket: Awaited<ReturnType<typeof getSocket>>;

  beforeEach(async () => {
    socket = await getSocket();
    socket._reset();
  });

  async function renderVoice(channelId: string | null = null, username = 'Alice') {
    const { useVoiceChannel } = await import('@/hooks/useVoiceChannel');
    return renderHook(() => useVoiceChannel(channelId, username));
  }

  it('sendMessage adds optimistic local message to messagesByChannel', async () => {
    const { result } = await renderVoice();

    act(() => {
      result.current.sendMessage('general', 'Hello!');
    });

    const msgs = result.current.messagesByChannel['general'] ?? [];
    expect(msgs.length).toBe(1);
    expect(msgs[0]!.text).toBe('Hello!');
    expect(msgs[0]!.username).toBe('Alice');
    expect(msgs[0]!.isLocal).toBe(true);
  });

  it('sendMessage emits chat-message with channelId and text', async () => {
    const { result } = await renderVoice();

    act(() => {
      result.current.sendMessage('random', 'Hey there');
    });

    expect(socket.emit).toHaveBeenCalledWith('chat-message', {
      channelId: 'random',
      text: 'Hey there',
    });
  });

  it('sendMessage ignores blank text', async () => {
    const { result } = await renderVoice();

    act(() => {
      result.current.sendMessage('general', '   ');
    });

    expect(result.current.messagesByChannel['general']).toBeUndefined();
    expect(socket.emit).not.toHaveBeenCalledWith('chat-message', expect.anything());
  });

  it('incoming chat-message event appends to correct channel', async () => {
    const { result } = await renderVoice();

    act(() => {
      socket._trigger('chat-message', {
        channelId: 'general',
        username: 'Bob',
        text: 'Hi Alice',
        timestamp: 1000,
      });
    });

    const msgs = result.current.messagesByChannel['general'] ?? [];
    expect(msgs.length).toBe(1);
    expect(msgs[0]!.isLocal).toBe(false);
    expect(msgs[0]!.username).toBe('Bob');
  });

  it('messages in different channels are kept separate', async () => {
    const { result } = await renderVoice();

    act(() => {
      result.current.sendMessage('general', 'in general');
      result.current.sendMessage('random', 'in random');
    });

    expect(result.current.messagesByChannel['general']!.length).toBe(1);
    expect(result.current.messagesByChannel['random']!.length).toBe(1);
  });
});

describe('useVoiceChannel — channelId=null', () => {
  let socket: Awaited<ReturnType<typeof getSocket>>;

  beforeEach(async () => {
    socket = await getSocket();
    socket._reset();
  });

  it('does not emit join-voice-channel when channelId is null', async () => {
    const { useVoiceChannel } = await import('@/hooks/useVoiceChannel');
    renderHook(() => useVoiceChannel(null, 'Alice'));

    expect(socket.emit).not.toHaveBeenCalledWith(
      'join-voice-channel',
      expect.anything(),
      expect.anything(),
    );
  });
});
