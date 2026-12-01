import { UiAtom } from '@effect/ui';
import { BoardTitle } from '@opsydyn/zloz-server/src/team-contract';
import { Schema } from 'effect';
import { Atom } from 'effect/reactivity';

/**
 * A board's name as the page last knew it, shared by the islands that show it.
 *
 * The shell's settings and the canvas are separate islands, so neither can own the
 * title for the other (ADR 0135). Each still receives it as a prop, which is what the
 * server draws. This holds what the browser has learned since: a rename made here, or
 * one a peer made that a presence reply carried. It starts empty on every page.
 */
const titleAtom = Atom.make<typeof BoardTitle.Type | null>(null).pipe(Atom.keepAlive);

export const SharedBoardTitle = UiAtom.share(titleAtom, {
  name: 'BoardTitle',
  schema: Schema.NullOr(BoardTitle),
});

/** Whether an island's own title is ahead of the shared one, and so worth sharing. */
export const ahead = (mine: typeof BoardTitle.Type, shared: typeof BoardTitle.Type | null) =>
  shared === null || mine.nameRevision > shared.nameRevision;
