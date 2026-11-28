import { UiSchema } from '@effect/ui';
import { Schema } from 'effect';

import { RoomView } from './contracts';

export const RoomConnection = UiSchema.TaggedEnum({
  Connecting: {},
  Live: { room: RoomView },
  Reconnecting: { lastKnownRoom: Schema.NullOr(RoomView) },
  Denied: {},
});
type RoomConnection = typeof RoomConnection.Type;

export const roomFor = (connection: RoomConnection) =>
  RoomConnection.match(connection, {
    Connecting: () => null,
    Live: ({ room }) => room,
    Reconnecting: ({ lastKnownRoom }) => lastKnownRoom,
    Denied: () => null,
  });
