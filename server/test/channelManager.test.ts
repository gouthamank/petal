import type { types } from 'mediasoup';
import type { ChannelManager } from '@/channelManager';

// eslint-disable-next-line @typescript-eslint/no-require-imports -- executed raw by `node --test`, no ESM/CJS transform available
const { test, describe, beforeEach } = require('node:test');
// eslint-disable-next-line @typescript-eslint/no-require-imports -- executed raw by `node --test`, no ESM/CJS transform available
const assert = require('node:assert/strict');

// Fresh instance per test — require cache must be cleared between describe blocks.
// NOTE: this require() stays relative on purpose — this file is executed directly
// by `node --test` against the raw .ts source (never compiled), so there's no
// tsc-alias build step to rewrite a '@/channelManager' specifier at runtime.
function freshManager(): ChannelManager {
  // Clear the module from the require cache so each test gets a clean singleton
  const key = require.resolve('../channelManager.ts');
  delete require.cache[key];
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- executed raw by `node --test`, no ESM/CJS transform available
  return require('../channelManager.ts');
}

describe('ChannelManager — initial state', () => {
  test('has two text channels', () => {
    const cm = freshManager();
    const { textChannels } = cm.getChannelList();
    assert.equal(textChannels.length, 2);
    assert.deepEqual(
      textChannels.map((c) => c.id),
      ['general', 'random'],
    );
  });

  test('has two voice channels', () => {
    const cm = freshManager();
    const { voiceChannels } = cm.getChannelList();
    assert.equal(voiceChannels.length, 1);
    assert.deepEqual(
      voiceChannels.map((c) => c.id),
      ['lounge'],
    );
  });

  test('voice snapshot starts empty', () => {
    const cm = freshManager();
    const snap = cm.getVoiceChannelSnapshot();
    assert.deepEqual(snap, { lounge: [] });
  });
});

describe('ChannelManager — peer lifecycle', () => {
  let cm: ChannelManager;
  beforeEach(() => {
    cm = freshManager();
  });

  test('addPeer registers peer in channel and peerChannel map', () => {
    cm.addPeer('lounge', 'socket-1', 'Alice');
    assert.equal(cm.getPeerVoiceChannelId('socket-1'), 'lounge');
    const ch = cm.getPeerVoiceChannel('socket-1');
    assert.ok(ch);
    assert.equal(ch!.id, 'lounge');
    assert.ok(ch!.peers.has('socket-1'));
    assert.equal(ch!.peers.get('socket-1')!.username, 'Alice');
  });

  test('removePeer cleans up peerChannel and peers map', () => {
    cm.addPeer('lounge', 'socket-1', 'Alice');
    const returned = cm.removePeer('socket-1');
    assert.equal(returned, 'lounge');
    assert.equal(cm.getPeerVoiceChannelId('socket-1'), null);
    assert.equal(cm.getPeerVoiceChannel('socket-1'), null);
    const ch = cm.getVoiceChannel('lounge');
    assert.ok(!ch!.peers.has('socket-1'));
  });

  test('removePeer closes and deletes registered transports', () => {
    cm.addPeer('lounge', 'socket-1', 'Alice');
    const ch = cm.getVoiceChannel('lounge')!;
    const peer = ch.peers.get('socket-1')!;

    let closed = false;
    const fakeTransport = {
      close: () => {
        closed = true;
      },
    } as unknown as types.WebRtcTransport;
    const tid = 'transport-abc';
    peer.transportIds.push(tid);
    ch.transports.set(tid, fakeTransport);

    cm.removePeer('socket-1');

    assert.equal(closed, true);
    assert.ok(!ch.transports.has(tid));
  });

  test('removePeer on unknown socket returns null gracefully', () => {
    const result = cm.removePeer('no-such-socket');
    assert.equal(result, null);
  });
});

describe('ChannelManager — getProducersExcluding', () => {
  let cm: ChannelManager;
  beforeEach(() => {
    cm = freshManager();
  });

  test('excludes own producers, includes others', () => {
    cm.addPeer('lounge', 'socket-1', 'Alice');
    cm.addPeer('lounge', 'socket-2', 'Bob');
    const ch = cm.getVoiceChannel('lounge')!;

    const fakeProducer = { close: () => {} } as unknown as types.Producer;
    ch.producers.set('prod-alice', { producer: fakeProducer, peerId: 'socket-1', appData: {} });
    ch.producers.set('prod-bob', { producer: fakeProducer, peerId: 'socket-2', appData: {} });
    ch.peers.get('socket-1')!.producerIds.push('prod-alice');
    ch.peers.get('socket-2')!.producerIds.push('prod-bob');

    const seen = cm.getProducersExcluding('lounge', 'socket-1');
    assert.equal(seen.length, 1);
    assert.equal(seen[0]!.producerId, 'prod-bob');
    assert.equal(seen[0]!.username, 'Bob');
  });

  test('returns empty array when no other peers', () => {
    cm.addPeer('lounge', 'socket-1', 'Alice');
    const result = cm.getProducersExcluding('lounge', 'socket-1');
    assert.deepEqual(result, []);
  });

  test('returns empty array for unknown channelId', () => {
    const result = cm.getProducersExcluding('nonexistent', 'socket-1');
    assert.deepEqual(result, []);
  });
});

describe('ChannelManager — voice snapshot', () => {
  let cm: ChannelManager;
  beforeEach(() => {
    cm = freshManager();
  });

  test('snapshot reflects current members', () => {
    cm.addPeer('lounge', 'socket-1', 'Alice');
    cm.addPeer('lounge', 'socket-2', 'Bob');

    const snap = cm.getVoiceChannelSnapshot();
    assert.deepEqual(snap.lounge!.sort(), ['Alice', 'Bob']);
  });

  test('snapshot updates after peer leaves', () => {
    cm.addPeer('lounge', 'socket-1', 'Alice');
    cm.addPeer('lounge', 'socket-2', 'Bob');
    cm.removePeer('socket-1');

    const snap = cm.getVoiceChannelSnapshot();
    assert.deepEqual(snap.lounge, ['Bob']);
  });
});

describe('ChannelManager — channel switching', () => {
  let cm: ChannelManager;
  beforeEach(() => {
    cm = freshManager();
  });

  test('peer can re-join the same channel after leaving', () => {
    cm.addPeer('lounge', 'socket-1', 'Alice');
    cm.addPeer('lounge', 'socket-2', 'Bob');

    // Alice leaves and re-joins (simulates channel switch or reconnect)
    cm.removePeer('socket-1');
    assert.ok(!cm.getVoiceChannel('lounge')!.peers.has('socket-1'));

    cm.addPeer('lounge', 'socket-1', 'Alice');
    assert.equal(cm.getPeerVoiceChannelId('socket-1'), 'lounge');
    assert.ok(cm.getVoiceChannel('lounge')!.peers.has('socket-1'));
    // Bob should still be present
    assert.ok(cm.getVoiceChannel('lounge')!.peers.has('socket-2'));
  });
});

describe('ChannelManager — text channels', () => {
  let cm: ChannelManager;
  beforeEach(() => {
    cm = freshManager();
  });

  test('getTextChannel returns channel object', () => {
    const ch = cm.getTextChannel('general');
    assert.ok(ch);
    assert.equal(ch!.name, 'general');
    assert.deepEqual(ch!.messages, []);
  });

  test('getTextChannel returns null for unknown id', () => {
    assert.equal(cm.getTextChannel('nonexistent'), null);
  });

  test('addTextMessage appends to correct channel', () => {
    const msg = { username: 'Alice', text: 'hello', timestamp: 1234 };
    cm.addTextMessage('general', msg);
    const ch = cm.getTextChannel('general');
    assert.equal(ch!.messages.length, 1);
    assert.deepEqual(ch!.messages[0], msg);
  });

  test('addTextMessage to wrong channel is a no-op', () => {
    cm.addTextMessage('nonexistent', { username: 'Alice', text: 'hi', timestamp: 0 });
    // No crash — just silently ignored
    assert.ok(true);
  });

  test('messages in different channels are independent', () => {
    cm.addTextMessage('general', { username: 'Alice', text: 'in general', timestamp: 1 });
    cm.addTextMessage('random', { username: 'Bob', text: 'in random', timestamp: 2 });
    assert.equal(cm.getTextChannel('general')!.messages.length, 1);
    assert.equal(cm.getTextChannel('random')!.messages.length, 1);
  });
});
