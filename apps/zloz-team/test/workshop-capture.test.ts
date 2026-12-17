import { expect, test } from 'bun:test';

import {
  createOperationDocument,
  decideOperation,
  resolveEventStormingNodeSemantics,
} from '@opsydyn/foldkit-zloz';
import { operationHash } from '@opsydyn/foldkit-zloz-alchemy/hash';
import { Option } from 'effect';

import { captureLines } from '../src/editor/capture';
import { init, Message, update, type Model } from '../src/editor/main';
import { createWorkshopNote, swapNotes } from '../src/editor/workshop';

const props = {
  teamId: 'team',
  diagramId: 'board',
  actorId: 'alice',
  role: 'editor' as const,
  name: 'Orders',
  startingView: 'event-storming' as const,
};
const scope = { teamId: 'team', diagramId: 'board', actorId: 'alice' };
const room = { ...scope, generation: 'one' };
const initial = createOperationDocument({ nodes: [], edges: [] });
const ready = () =>
  update(
    update(init(props).model, Message.SucceededIdentity({ generation: 'one' })).model,
    Message.ObservedFrame({
      room,
      run: 0,
      frame: { target: room, sourceVersion: 1, document: initial, coverage: [] },
    }),
  ).model;
const submit = (board: Model, text: string) =>
  update(update(board, Message.ChangedCaptureText({ text })).model, Message.SubmittedCapture())
    .model;
const start = () => update(ready(), Message.OpenedCapture()).model;

test('the placement checks real bounds after a drag and skips wide architecture nodes', () => {
  const existing = {
    ...createWorkshopNote('command', 'a', []),
    position: { x: 30, y: 80 },
    size: { width: 425, height: 108 },
  };
  const added = createWorkshopNote('domain-event', 'b', [existing], 'Order placed');
  expect(added.position.x).toBeGreaterThan(455);
  expect(added.label).toBe('Order placed');
  expect(resolveEventStormingNodeSemantics(added)).toEqual({
    kind: 'participant',
    role: 'domain-event',
  });
});
test('earlier and later exchange positions in a single version-checked operation', () => {
  const a = createWorkshopNote('domain-event', 'a', []);
  const b = createWorkshopNote('policy', 'b', [a]);
  const doc = createOperationDocument({ nodes: [a, b], edges: [] });
  expect(Option.isNone(swapNotes(doc, 'a', 'earlier'))).toBe(true);
  const operation = Option.getOrThrow(swapNotes(doc, 'a', 'later'));

  const result = decideOperation(doc, { version: 1, operationId: 'move', operation }, scope);
  expect(result.document.graph.nodes.map((n) => n.position)).toEqual([b.position, a.position]);
  expect(result.document.undo).toHaveLength(1);
});
test('paste preserves order, strips whitespace and starts no shared work until submitted', () => {
  expect(captureLines('  Order placed  \r\n\n Paid\n')).toEqual(['Order placed', 'Paid']);
  const model = update(start(), Message.ChangedCaptureText({ text: 'Order placed\nPaid' })).model;
  expect(model.session.pending).toBeNull();
  expect(update(model, Message.ClosedCapture()).model.session.pending).toBeNull();
  expect(
    update({ ...model, role: 'viewer' }, Message.SubmittedCapture()).model.session.pending,
  ).toBeNull();
});
test('acknowledgement advances the queue once with a fresh revision and keeps a new draft', async () => {
  const posting = submit(start(), 'Order placed\nPaid');
  const request = posting.session.pending!.request;
  const hash = await operationHash(request);
  const prepared = update(posting, Message.PreparedEdit({ room, request, hash })).model;
  const typed = update(prepared, Message.ChangedCaptureText({ text: 'Shipped' })).model;
  const decision = decideOperation(initial, request, scope);
  const frame = {
    target: room,
    sourceVersion: 2,
    document: { ...decision.document, undo: [] },
    coverage: [
      {
        actorId: 'alice',
        operationId: request.operationId,
        requestHash: hash,
        documentVersion: 1,
        status: 'accepted' as const,
      },
    ],
  };
  const step = update(typed, Message.ObservedFrame({ room, run: 0, frame }));
  expect(step.model.session.pending?.request.operation).toMatchObject({
    type: 'AddNode',
    expectedVersion: 1,
    node: { label: 'Paid' },
  });
  expect(step.model.capture).toMatchObject({ text: 'Shipped' });
  const stopped = update(typed, Message.ClosedCapture()).model;
  const settled = update(stopped, Message.ObservedFrame({ room, run: 0, frame })).model;
  expect(settled.capture).toMatchObject({ _tag: 'Editing', text: 'Paid\nShipped', saved: 1 });
  expect(settled.session.pending).toBeNull();
  const repeated = update(step.model, Message.ObservedFrame({ room, run: 0, frame }));
  expect(repeated.model.serial).toBe(step.model.serial);
});
test('failure restores the unconfirmed lines and prevents an automatic resubmit', () => {
  const failed = update(submit(start(), 'One\nTwo'), Message.FailedPreparation({ room })).model;
  expect(failed.capture).toMatchObject({ _tag: 'Editing', text: 'One\nTwo' });
  expect(failed.session.pending).toBeNull();
});

test('an invalid batch stays private and Escape preserves the draft', () => {
  for (const text of ['Fine\n' + 'x'.repeat(121), Array(51).fill('Event').join('\n')]) {
    const draft = submit(start(), text);
    expect(draft.session.pending).toBeNull();
    expect(update(draft, Message.PressedCaptureEscape()).model.capture).toMatchObject({ text });
  }
});
