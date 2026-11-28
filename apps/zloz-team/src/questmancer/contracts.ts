import { Schema } from 'effect';

export const Id = Schema.String.check(
  Schema.isPattern(/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/),
);
const prompt = Schema.String.pipe(Schema.decodeTo(Schema.Trim)).check(
  Schema.isBetweenLength(3, 400),
);
const title = Schema.String.pipe(Schema.decodeTo(Schema.Trim)).check(Schema.isBetweenLength(1, 72));
export const Start = Schema.Union([
  Schema.Struct({ id: Id, prompt, kind: Schema.optionalKey(Schema.Literal('sprite')) }),
  Schema.Struct({
    id: Id,
    prompt,
    kind: Schema.Literal('backdrop'),
    title,
  }),
]);
export const Apply = Schema.Struct({ id: Id });
export const Reveal = Schema.Struct({ id: Id, style: Schema.Literals(['plain', 'generated']) });
export const LedgerRevision = Schema.Int.check(
  Schema.isBetween({ minimum: 0, maximum: Number.MAX_SAFE_INTEGER }),
);
export const CaptureRoom = Schema.Struct({
  roomId: LedgerRevision,
  expectedBackdrop: LedgerRevision,
});
export const EditLedgerEntry = Schema.Struct({
  id: LedgerRevision,
  expectedRevision: LedgerRevision,
  title,
  notes: Schema.String.check(Schema.isMaxLength(1500)),
});
export const PublishLedgerEntry = Schema.Struct({
  id: LedgerRevision,
  expectedVersion: LedgerRevision,
  title,
  recap: Schema.String.check(Schema.isMaxLength(1500)),
});
export const artwork = {
  sprite: { width: 32, height: 48, maxBytes: 96_000 },
  backdrop: { width: 1024, height: 576, maxBytes: 2_500_000 },
} as const;
export type ArtKind = keyof typeof artwork;
export const Move = Schema.Struct({
  id: Schema.Literals(['pip', 'mira', 'brasswick', 'wicket']),
  x: Schema.Number.check(Schema.isFinite(), Schema.isBetween({ minimum: 0, maximum: 1440 })),
  y: Schema.Number.check(Schema.isFinite(), Schema.isBetween({ minimum: 0, maximum: 746 })),
  expected: Schema.Int.check(Schema.isGreaterThanOrEqualTo(0)),
});

export type Role = 'dm' | 'player';
const Token = Schema.Struct({
  id: Move.fields.id,
  label: Schema.String,
  x: Schema.Number,
  y: Schema.Number,
  positionVersion: Schema.Number,
  artVersion: Schema.Number,
  assetId: Schema.NullOr(Schema.String),
});
export type Token = typeof Token.Type;
const backdropFields = {
  title: Schema.String,
  revision: Schema.Number,
  roomRevision: Schema.optionalKey(Schema.Number),
};
const Backdrop = Schema.Union([
  Schema.Struct({ ...backdropFields, style: Schema.Literals(['original', 'plain']) }),
  Schema.Struct({ ...backdropFields, style: Schema.Literal('generated'), assetId: Schema.String }),
]);
export type Backdrop = typeof Backdrop.Type;
export const roomIdentity = (backdrop: Backdrop) => backdrop.roomRevision ?? backdrop.revision;
const Publication = Schema.Struct({
  version: Schema.Number,
  title: Schema.String,
  recap: Schema.String,
});
export type Publication = typeof Publication.Type;
export type LedgerEntry = Readonly<{
  id: number;
  revision: number;
  room: Backdrop;
  title: string;
  notes: string;
  published?: Publication;
}>;
export const PartyLedgerEntry = Schema.Struct({
  ...Publication.fields,
  id: Schema.Number,
  room: Schema.Struct({
    title: Schema.String,
    style: Schema.Literals(['original', 'plain', 'generated']),
  }),
});
export type PartyLedgerEntry = typeof PartyLedgerEntry.Type;
export const partyEntryFor = (entry: LedgerEntry, publication: Publication): PartyLedgerEntry => ({
  id: entry.id,
  version: publication.version,
  title: publication.title,
  recap: publication.recap,
  room: { title: entry.room.title, style: entry.room.style },
});
const Scene = Schema.Struct({
  version: Schema.Number,
  tokens: Schema.Array(Token),
  backdrop: Backdrop,
});
export type Scene = typeof Scene.Type;
export const initialScene: Scene = {
  version: 0,
  backdrop: { title: 'The Aurora Gate', revision: 0, style: 'original' },
  tokens: (
    [
      { id: 'pip', label: 'Pip', x: 540, y: 674 },
      { id: 'mira', label: 'Mira', x: 725, y: 647 },
      { id: 'brasswick', label: 'Brasswick', x: 895, y: 706 },
      { id: 'wicket', label: 'Wicket', x: 1070, y: 651 },
    ] as const
  ).map(({ id, label, x, y }) => ({
    id,
    label,
    x,
    y,
    positionVersion: 0,
    artVersion: 0,
    assetId: null,
  })),
};

function jobSchema<const Fields extends Schema.Struct.Fields>(fields: Fields) {
  const common = {
    ...fields,
    id: Schema.String,
    prompt: Schema.String,
    artVersion: Schema.Number,
    assetId: Schema.String,
  };
  return Schema.Union([
    Schema.Struct({ ...common, status: Schema.Literals(['pending', 'ready', 'failed']) }),
    Schema.Struct({ ...common, status: Schema.Literal('applied'), version: Schema.Number }),
  ]);
}
const SpriteJob = jobSchema({ kind: Schema.optionalKey(Schema.Literal('sprite')) });
const BackdropJob = jobSchema({
  kind: Schema.Literal('backdrop'),
  title: Schema.String,
  plainVersion: Schema.optionalKey(Schema.Number),
});
export type SpriteJob = typeof SpriteJob.Type;
export type BackdropJob = typeof BackdropJob.Type;
export type Job = SpriteJob | BackdropJob;
export const RoomView = Schema.Struct({
  ...Scene.fields,
  role: Schema.Literals(['dm', 'player']),
  job: Schema.optionalKey(SpriteJob),
  backdropJob: Schema.optionalKey(BackdropJob),
});
export type RoomView = typeof RoomView.Type;
export const seats = ['mira', 'brasswick', 'wicket'] as const;
export type Seat = (typeof seats)[number];
export type Participant =
  | { role: 'dm'; joined: true }
  | { role: 'player'; seat: Seat; joined: boolean };
export const seatNames = {
  mira: 'Mira',
  brasswick: 'Brasswick',
  wicket: 'Wicket',
};
export const mayMove = (participant: Participant, token: string) =>
  participant.role === 'dm' || token === participant.seat;
const AccountId = Schema.String.check(Schema.isPattern(/^[A-Za-z0-9_-]{1,128}$/));
export const InviteSeats = Schema.Tuple([AccountId, AccountId, AccountId]);
export const isAccountId = Schema.is(AccountId);
export const RoomNotice = Schema.Literals(['room', 'party-ledger']);
export type RoomNotice = typeof RoomNotice.Type;
