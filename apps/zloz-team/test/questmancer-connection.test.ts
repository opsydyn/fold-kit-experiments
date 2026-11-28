import { expect, test } from 'bun:test';

import { Schema } from 'effect';

import { RoomConnection, roomFor } from '../src/questmancer/connection';
import { initialScene, type RoomView } from '../src/questmancer/contracts';

test('live and reconnecting snapshots encode their room in the appropriate case', () => {
  const room: RoomView = { ...initialScene, role: 'player' };
  const encode = Schema.encodeSync(RoomConnection);
  const decode = Schema.decodeUnknownSync(RoomConnection);
  const live = decode(encode(RoomConnection.Live({ room })));
  const reconnecting = decode(encode(RoomConnection.Reconnecting({ lastKnownRoom: room })));

  expect(roomFor(live)).toEqual(room);
  expect(roomFor(reconnecting)).toEqual(room);
  expect(roomFor(RoomConnection.Reconnecting({ lastKnownRoom: null }))).toBeNull();
  expect(roomFor(RoomConnection.Connecting())).toBeNull();
  expect(roomFor(RoomConnection.Denied())).toBeNull();
  expect(encode(RoomConnection.Denied())).toEqual({ _tag: 'Denied' });
});

test('the connection schema rejects live snapshots without a room projection', () => {
  const isConnection = Schema.is(RoomConnection);

  expect(isConnection({ _tag: 'Live' })).toBe(false);
  expect(isConnection({ _tag: 'Live', room: null })).toBe(false);
  expect(isConnection({ _tag: 'Live', room: { role: 'player' } })).toBe(false);
  expect(isConnection({ _tag: 'Reconnecting' })).toBe(false);
});
