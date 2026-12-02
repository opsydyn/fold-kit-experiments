// A component library as a consumer installs one: its own package, with Effect as a peer.
// tools/astro-compat.ts checks that it and the app that uses it load one copy of Effect.
import { Schema } from 'effect';
import { Html } from 'effect/ui/html';

export const LibraryNote = Html.component({
  name: 'CompatLibraryNote',
  props: Schema.Struct({ text: Schema.String }),
  model: Schema.String,
  message: Schema.Never,
}).make({
  init: ({ props }) => props.text,
  update: ({ model }) => model,
  view: (h, text) => h.p.attr('data-library', 'note').children(text),
});

/** The library's own view of Effect UI, for the app to compare with its own. */
export { Html as LibraryHtml };
