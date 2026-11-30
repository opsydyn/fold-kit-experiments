import { expect, test } from 'bun:test';

import { UiSchema } from '@effect/ui';
import { Html } from '@effect/ui/html';
import { HtmlPlay } from '@effect/ui/html/testing';
import { Locator, TestHost } from '@effect/ui/testing';
import { createOperationDocument, parseGraph } from '@opsydyn/foldkit-zloz';
import type { DiagramFrame } from '@opsydyn/foldkit-zloz-alchemy/session';
import { parseCouplingAssessment } from '@opsydyn/foldkit-zloz/coupling';
import { Effect, Schema, type Scope } from 'effect';

import graph from '../../../packages/foldkit-zloz/test/fixtures/operations-v1.json';
import { ObserveCouplingWidth, view } from '../src/editor/coupling/effect-ui';
import { Message } from '../src/editor/coupling/message';
import { init, Model, type Model as CouplingModel } from '../src/editor/coupling/model';
import { observe, update } from '../src/editor/coupling/update';
import fixture from './fixtures/coupling-projection-v1.json';

// The map's width comes from a mount on its own column. The browser test resizes a real
// page to drive it; here the test host records the mount and the test answers it.
const frame: DiagramFrame = {
  target: { teamId: 'team-a', diagramId: 'diagram-a' },
  sourceVersion: 11,
  document: {
    ...createOperationDocument(parseGraph(JSON.stringify({ version: 1, graph: graph.graph }))),
    version: 7,
  },
  coverage: [],
  assessments: [
    {
      revision: 1,
      authoredBy: 'alice',
      operationId: 'a1',
      assessment: parseCouplingAssessment(JSON.stringify(fixture.assessment)),
    },
  ],
};
const Fixture = UiSchema.TaggedEnum({
  GotCouplingMessage: { message: Message },
  ClickedDisconnect: {},
});
// SAFETY: the Model schema types `source` and `projection` as unknown; only
// `observe` and `update` write them, here as in the app.
const typed = (model: typeof Model.Type) => model as CouplingModel;
const Map = Html.component({
  name: 'CouplingMapFixture',
  model: Schema.Struct({ coupling: Model, notice: Schema.String }),
  message: Fixture,
}).make({
  init: () => ({ coupling: observe(init(), frame), notice: '' }),
  update: ($, message) =>
    Fixture.match(message, {
      GotCouplingMessage: (got) => ({
        ...$.model,
        coupling: update(typed($.model.coupling), got.message).model,
      }),
      ClickedDisconnect: () => ({ ...$.model, notice: $.model.notice ? '' : 'Reconnecting.' }),
    }),
  view: (h, model) =>
    h.div.children(
      h.button
        .attr('type', 'button')
        .on('click', Fixture.ClickedDisconnect())
        .children('disconnect'),
      view(typed(model.coupling), h, (message) => Fixture.GotCouplingMessage({ message }), {
        selectedId: null,
        connectionNotice: model.notice,
      }),
    ),
});
const marks = Locator.attr('class', 'chart-orbit-mark');
// oxlint-disable-next-line linteffect/no-effect-wrapper-alias -- Each test runs on its own host.
const played = <A>(steps: Effect.Effect<A, unknown, TestHost.TestHost | Scope.Scope>) =>
  Effect.runPromise(steps.pipe(Effect.scoped, Effect.provide(TestHost.layer())));

test('the map draws its chart only once its column measures 300px, and follows each resize', () =>
  played(
    Effect.gen(function* () {
      const play = yield* HtmlPlay.make(Map, {});
      yield* play.expectMount(ObserveCouplingWidth());
      yield* play.expect(marks).toHaveCount(0);
      for (const [width, count] of [
        [299.9, 0],
        [300.4, 1],
        [280, 0],
        [390, 1],
      ] as const) {
        yield* play.mounted(ObserveCouplingWidth, Message.RecordedWidth({ width }));
        yield* play.expect(marks).toHaveCount(count);
      }
    }),
  ));

test('a connection notice above the map leaves its width observer and chart in place', () =>
  played(
    Effect.gen(function* () {
      const play = yield* HtmlPlay.make(Map, {});
      const { host } = yield* TestHost.TestHost;
      yield* play.mounted(ObserveCouplingWidth, Message.RecordedWidth({ width: 390 }));
      const [before, ...others] = host.mounts();
      expect(others).toEqual([]);
      // The notice comes, then goes, as it does just after a page loads.
      for (const shown of [true, false]) {
        yield* play.click('disconnect');
        yield* play.expect(Locator.text('Reconnecting.')).toHaveCount(shown ? 1 : 0);
        // The same record on the same node, not equal ones: a rebuilt column gets a new
        // mount, which in a browser is a new ResizeObserver.
        expect(host.mounts()[0] === before).toBe(true);
        expect(host.mounts()[0]?.node === before?.node).toBe(true);
        expect(host.mounts()).toHaveLength(1);
      }
      yield* play.expect(marks).toHaveCount(1);
    }),
  ));
