import { UiAtom } from '@effect/ui';
import { Schema } from 'effect';
import { Atom } from 'effect/reactivity';

import { MotionPreference } from './appearance/preferences';

/**
 * The board motion preference as the page last set it, shared by the islands it affects.
 *
 * The appearance menu and the canvas are separate islands (ADR 0135). The menu takes the
 * saved preference as a prop, which is what the server draws. This holds a choice made
 * since, so the canvas can follow it. It starts empty on every page.
 */
const motionAtom = Atom.make<MotionPreference | null>(null).pipe(Atom.keepAlive);

export const SharedBoardMotion = UiAtom.share(motionAtom, {
  name: 'BoardMotion',
  schema: Schema.NullOr(MotionPreference),
});
