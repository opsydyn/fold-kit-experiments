import { expect, test } from 'bun:test';

import { createOperationDocument, parseGraph } from '@opsydyn/foldkit-zloz';

import fixture from '../../../packages/foldkit-zloz/test/fixtures/operations-v1.json';
import { init, Message, update } from '../src/editor/main';

const props = {
  teamId: 'team-a',
  diagramId: 'diagram-a',
  actorId: 'alice',
  role: 'owner' as const,
  name: 'Hover test',
};
const room = { ...props, generation: 'generation' };
const target = { teamId: props.teamId, diagramId: props.diagramId };
const frame = {
  target,
  sourceVersion: 10,
  document: createOperationDocument(
    parseGraph(JSON.stringify({ version: 1, graph: fixture.graph })),
  ),
  coverage: [],
};
const feed = { format: 'foldkit-zloz-feed', version: 1, target, cursor: 70, sourceVersion: 10 };
const ready = () =>
  update(
    update(init(props).model, Message.SucceededIdentity({ generation: room.generation })).model,
    Message.SucceededSnapshot({ room, run: 0, frame, feed, role: 'owner' }),
  ).model;
const moved = (x: number, y: number) =>
  Message.ObservedEditorInput({ event: { type: 'PointerMoved', pointer: 1, point: { x, y } } });

// Effect UI renders whenever `update` returns a new Model. A pointer crossing the canvas
// sends one of these per event, so each must hand back the Model it was given.
test('a pointer move with no gesture returns the same Model', () => {
  const model = ready();
  const first = update(model, moved(40, 50));
  expect(first.model).toBe(model);
  expect(first.commands ?? []).toEqual([]);
  expect(update(first.model, moved(240, 150)).model).toBe(model);
});

test('a pointer move during a pan still changes the Model', () => {
  const model = ready();
  const started = update(
    model,
    Message.ObservedEditorInput({
      event: { type: 'PanStarted', pointer: 1, point: { x: 10, y: 10 } },
    }),
  ).model;
  expect(update(started, moved(60, 80)).model).not.toBe(started);
});

test('the presence tick sends the sampled pointer as a board position', () => {
  const model = ready();
  const panned = update(
    update(
      model,
      Message.ObservedEditorInput({
        event: { type: 'PanStarted', pointer: 1, point: { x: 0, y: 0 } },
      }),
    ).model,
    moved(30, 20),
  ).model;
  const sent = (pointer: { readonly x: number; readonly y: number } | null) =>
    JSON.stringify(update(panned, Message.ObservedTick({ room, pointer })).commands);
  // The pointer has not moved on screen, so the board position follows the pan.
  expect(sent({ x: 130, y: 120 })).toContain('"cursor":{"x":100,"y":100}');
  expect(sent(null)).toContain('"cursor":null');
});

test('skipping presence still reconciles an unresolved connection and respects access loss', () => {
  const model = update(
    init(props).model,
    Message.SucceededIdentity({ generation: room.generation }),
  ).model;
  const event = Message.ObservedRecoveryTick({ room });
  const calls = JSON.stringify(update(model, event).commands);
  expect(calls).toContain('LoadSharedDiagram');
  expect(calls).not.toContain('SendDiagramPresence');
  const denied = update(model, Message.FailedPresence({ room, status: 403 })).model;
  expect(update(denied, event).commands).toBeUndefined();
  expect(update(denied, Message.ObservedTick({ room, pointer: null })).commands).toBeUndefined();
});
