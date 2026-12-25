/**
 * @jest-environment node
 */

import WebSocket from 'ws';
import { once } from 'events';
import { createMatchmakingServer } from '../apps/games/battleship/net/server';

describe('battleship matchmaking server', () => {
  test('pairs players and relays moves', async () => {
    const server = createMatchmakingServer(0);
    await once(server, 'listening');
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('Expected a TCP listener');
    const url = `ws://127.0.0.1:${address.port}`;
    const read = async (socket: WebSocket) => JSON.parse((await once(socket, 'message'))[0].toString());
    const a = new WebSocket(url);
    const b = new WebSocket(url);
    try {
      // Register both listeners before either socket opens. The server sends
      // start during the second handshake, often before the client's open event.
      const [startA, startB] = await Promise.all([read(a), read(b)]);
      expect(startA.type).toBe('start');
      expect(startB.type).toBe('start');
      expect([startA.player, startB.player].sort()).toEqual([1, 2]);

      const moveForB = read(b);
      a.send('null');
      a.send(JSON.stringify({ type: 'move', index: 100 }));
      a.send(JSON.stringify({ type: 'move', index: 5 }));
      await expect(moveForB).resolves.toEqual({ type: 'move', index: 5 });

      const moveForA = read(a);
      b.send(JSON.stringify({ type: 'move', index: 7 }));
      await expect(moveForA).resolves.toEqual({ type: 'move', index: 7 });

      const ended = read(b);
      a.close();
      await expect(ended).resolves.toEqual({ type: 'end' });
    } finally {
      const closed = once(server, 'close');
      a.terminate();
      b.terminate();
      server.close();
      await closed;
    }
  }, 10000);
});
