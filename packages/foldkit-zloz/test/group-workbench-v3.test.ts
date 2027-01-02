import { expect, test } from 'bun:test';

import { captureGroupDocumentV3 } from '../src/group-document-v3';
import {
  createGroupWorkbenchV3,
  updateGroupWorkbenchV3,
  groupWorkbenchGraphV3,
} from '../src/group-workbench-v3';
import wire from './fixtures/group-document-v3-ported.json';
const init = () => createGroupWorkbenchV3(captureGroupDocumentV3(wire), { sessionId: 'native-v3' });
test('pointer preview remains transient, snaps once, checks live protection at release and creates one Undo', () => {
  const before = init();
  const start = updateGroupWorkbenchV3(before, {
    type: 'NodeDragStarted',
    id: 'g',
    pointer: 4,
    point: { x: 0, y: 0 },
  });
  const preview = updateGroupWorkbenchV3(
    start,
    { type: 'PointerMoved', pointer: 4, point: { x: 26, y: 13 } },
    {},
    { grid: 10 },
  );
  expect(preview.editor).toBe(before.editor);
  expect(groupWorkbenchGraphV3(preview).nodes[1]?.position).toEqual({ x: 120, y: 90 });
  const veto = updateGroupWorkbenchV3(
    preview,
    { type: 'PointerReleased', pointer: 4 },
    { canMoveNode: () => 'Locked now.' },
  );
  expect(veto.editor).toBe(before.editor);
  expect(veto.status).toBe('Locked now.');
  const applied = updateGroupWorkbenchV3(preview, { type: 'PointerReleased', pointer: 4 });
  expect(applied.editor.history.past).toHaveLength(1);
  expect(updateGroupWorkbenchV3(applied, { type: 'UndoPressed' }).editor.document).toEqual(
    before.editor.document,
  );
});
test('cancellation, stale source, foreign pointer and busy lifecycle never publish a partial drag', () => {
  const before = init(),
    start = updateGroupWorkbenchV3(before, {
      type: 'NodeDragStarted',
      id: 'g',
      pointer: 4,
      point: { x: 0, y: 0 },
    });
  expect(updateGroupWorkbenchV3(start, { type: 'PointerReleased', pointer: 5 })).toBe(start);
  expect(updateGroupWorkbenchV3(start, { type: 'GestureCancelled' }).editor).toBe(before.editor);
  const moved = updateGroupWorkbenchV3(start, {
    type: 'PointerMoved',
    pointer: 4,
    point: { x: 40, y: 0 },
  });
  const stale = { ...moved, editor: { ...moved.editor, revision: 1 } };
  expect(updateGroupWorkbenchV3(stale, { type: 'PointerReleased', pointer: 4 }).editor).toBe(
    stale.editor,
  );
  expect(updateGroupWorkbenchV3(moved, { type: 'UndoPressed' }).status).toContain('gesture');
  const busy = {
    ...moved,
    editor: { ...moved.editor, activity: { type: 'busy' as const, reason: 'Host operation.' } },
  };
  expect(updateGroupWorkbenchV3(busy, { type: 'PointerReleased', pointer: 4 }).status).toBe(
    'Host operation.',
  );
});
test('keyboard selection obeys policies, group controls retain capabilities and read-only cannot edit', () => {
  const before = init();
  expect(
    updateGroupWorkbenchV3(
      before,
      { type: 'NodeSelected', id: 'g', additive: false },
      { canSelectNode: () => 'Protected.' },
    ).selectedNodeIds,
  ).toEqual([]);
  const selected = updateGroupWorkbenchV3(before, {
    type: 'NodeSelected',
    id: 'g',
    additive: false,
  });
  const moved = updateGroupWorkbenchV3(selected, {
    type: 'SelectionNudged',
    delta: { x: 5, y: 0 },
  });
  expect(moved.editor.document.capabilities).toEqual({ groupPorts: true });
  const readonly = { ...selected, editor: { ...selected.editor, readOnly: true } };
  expect(updateGroupWorkbenchV3(readonly, { type: 'DeletePressed' }).editor).toBe(readonly.editor);
  const collapsed = updateGroupWorkbenchV3(selected, { type: 'GroupCollapseToggled', id: 'g' });
  expect(collapsed.editor).toBe(before.editor);
  expect(collapsed.collapsedGroupIds).toEqual(['g']);
});
test('click/keyboard and drag connection creation both use strict eligibility and one atomic frame', () => {
  const base = init();
  const document = captureGroupDocumentV3({
    ...base.editor.document,
    graph: { ...base.editor.document.graph, edges: [] },
  });
  const before = createGroupWorkbenchV3(document, { sessionId: 'connection' });
  const source = updateGroupWorkbenchV3(before, {
    type: 'PortActivated',
    endpoint: { node: 'g', port: 'out' },
  });
  const result = updateGroupWorkbenchV3(source, {
    type: 'PortActivated',
    endpoint: { node: 'b', port: 'in' },
  });
  expect(result.editor.document.graph.edges[0]?.source).toEqual({ node: 'g', port: 'out' });
  expect(result.editor.history.past).toHaveLength(1);
  const start = updateGroupWorkbenchV3(before, {
    type: 'ConnectionDragStarted',
    pointer: 2,
    point: { x: 0, y: 0 },
    endpoint: { node: 'g', port: 'out' },
  });
  const hover = updateGroupWorkbenchV3(start, {
    type: 'PointerMoved',
    pointer: 2,
    point: { x: 30, y: 0 },
    target: { node: 'b', port: 'in' },
  });
  expect(
    updateGroupWorkbenchV3(
      hover,
      { type: 'PointerReleased', pointer: 2 },
      { canConnect: () => 'No new wires.' },
    ).editor,
  ).toBe(before.editor);
  expect(
    updateGroupWorkbenchV3(hover, { type: 'PointerReleased', pointer: 2 }).editor.history.past,
  ).toHaveLength(1);
});
test('session clipboard is transient, live guarded, repeatable and supports one Undo without restoring clipboard authority', () => {
  const selected = updateGroupWorkbenchV3(init(), {
    type: 'NodeSelected',
    id: 'g',
    additive: false,
  });
  const copied = updateGroupWorkbenchV3(selected, { type: 'CopyPressed' });
  expect(copied.editor).toBe(selected.editor);
  expect(copied.clipboard?.document.graph.nodes.map((n) => n.id)).toEqual(['child', 'g']);
  expect(copied.clipboardFindings[0]?.code).toBe('boundary-edge-omitted');
  const blocked = updateGroupWorkbenchV3(
    copied,
    { type: 'PastePressed' },
    { canEditPort: () => 'Interfaces frozen.' },
  );
  expect(blocked.editor).toBe(copied.editor);
  expect(blocked.status).toBe('Interfaces frozen.');
  const pasted = updateGroupWorkbenchV3(copied, { type: 'PastePressed' }, {}, { grid: 20 });
  expect(pasted.editor.document.graph.nodes).toHaveLength(5);
  expect(pasted.selectedNodeIds).toHaveLength(1);
  expect(pasted.editor.history.past).toHaveLength(1);
  expect(pasted.clipboard).toBe(copied.clipboard);
  const repeated = updateGroupWorkbenchV3(pasted, { type: 'PastePressed' }, {}, { grid: 20 });
  expect(repeated.editor.document.graph.nodes).toHaveLength(7);
  expect(repeated.editor.document.graph.nodes[5]?.position).toEqual({ x: 220, y: 220 });
  const protectedUndo = updateGroupWorkbenchV3(
    pasted,
    { type: 'UndoPressed' },
    { canDelete: () => 'Pasted boundary locked.' },
  );
  expect(protectedUndo.editor).toBe(pasted.editor);
  const undone = updateGroupWorkbenchV3(pasted, { type: 'UndoPressed' });
  expect(undone.editor.document).toEqual(copied.editor.document);
  expect(undone.clipboard).toBe(copied.clipboard);
  const redo = updateGroupWorkbenchV3(undone, { type: 'RedoPressed' });
  expect(redo.editor.document).toEqual(pasted.editor.document);
  const readOnly = { ...copied, editor: { ...copied.editor, readOnly: true } };
  expect(updateGroupWorkbenchV3(readOnly, { type: 'CopyPressed' }).status).toContain(
    'Selection copied',
  );
  expect(updateGroupWorkbenchV3(readOnly, { type: 'PastePressed' }).editor).toBe(readOnly.editor);
  const deniedCopy = updateGroupWorkbenchV3(
    copied,
    { type: 'CopyPressed' },
    { canCopyGroupFragmentV3: () => 'Copy protected.' },
  );
  expect(deniedCopy.clipboard).toBe(copied.clipboard);
  expect(deniedCopy.status).toBe('Copy protected.');
  const gesture = updateGroupWorkbenchV3(copied, {
    type: 'NodeDragStarted',
    id: 'g',
    point: { x: 0, y: 0 },
    pointer: 9,
  });
  expect(updateGroupWorkbenchV3(gesture, { type: 'PastePressed' }).editor).toBe(copied.editor);
});

test('the view draws from the plan the reducer made, until the policy or the editor differs', () => {
  const start = updateGroupWorkbenchV3(init(), {
    type: 'NodeDragStarted',
    id: 'g',
    pointer: 4,
    point: { x: 0, y: 0 },
  });
  const policy = {};
  const preview = updateGroupWorkbenchV3(
    start,
    { type: 'PointerMoved', pointer: 4, point: { x: 26, y: 13 } },
    policy,
    { grid: 10 },
  );
  // One plan: the transient graph is the same value each time it is asked for.
  const drawn = groupWorkbenchGraphV3(preview, policy);
  expect(drawn).not.toBe(preview.editor.document.graph);
  expect(groupWorkbenchGraphV3(preview, {})).toBe(drawn);
  // The same gesture against another editor is planned again.
  const elsewhere = { ...preview, editor: init().editor };
  expect(groupWorkbenchGraphV3(elsewhere, policy)).not.toBe(drawn);
  expect(groupWorkbenchGraphV3(elsewhere, policy)).toEqual(drawn);
  // Planned once more for this editor, so the next check meets a plan made with `policy`.
  expect(groupWorkbenchGraphV3(preview, policy)).toEqual(drawn);
  // A policy that answers differently is asked, and its veto leaves the committed graph.
  expect(groupWorkbenchGraphV3(preview, { canMoveNode: () => 'Locked now.' })).toBe(
    preview.editor.document.graph,
  );
});

test('a move preview reuses untouched geometry and matches the live transaction', () => {
  const before = init();
  const original = before.editor.document.graph;
  for (const id of ['child', 'g', 'b']) {
    const start = updateGroupWorkbenchV3(before, {
      type: 'NodeDragStarted',
      id,
      pointer: 4,
      point: { x: 0, y: 0 },
    });
    for (const point of [
      { x: 26, y: 13 },
      { x: -40, y: 125 },
    ]) {
      const preview = updateGroupWorkbenchV3(start, { type: 'PointerMoved', pointer: 4, point });
      const drawn = groupWorkbenchGraphV3(preview);
      const commit = updateGroupWorkbenchV3(preview, { type: 'PointerReleased', pointer: 4 });
      expect(drawn).toEqual(commit.editor.document.graph);
      expect(drawn.edges).toBe(original.edges);
      expect(drawn.nodes[id === 'b' ? 0 : 2]).toBe(original.nodes[id === 'b' ? 0 : 2]);
      expect(Object.isFrozen(drawn.nodes.find((node) => node.id === id)?.position)).toBe(true);
      expect(preview.editor.document.graph).toBe(original);
      expect(updateGroupWorkbenchV3(preview, { type: 'GestureCancelled' }).editor).toBe(
        before.editor,
      );
      expect(commit.editor.history.past).toHaveLength(1);
    }
  }
});
test('move preview honors constraints, ancestor expansion and whole-document vetoes', () => {
  for (const settings of [{ extent: 'parent' }, { expandParent: true }]) {
    const document = captureGroupDocumentV3({
      ...wire,
      graph: {
        ...wire.graph,
        nodes: wire.graph.nodes.map((n) => (n.id === 'child' ? { ...n, ...settings } : n)),
      },
    });
    const before = createGroupWorkbenchV3(document, { sessionId: 'nested' });
    const start = updateGroupWorkbenchV3(before, {
      type: 'NodeDragStarted',
      id: 'child',
      pointer: 1,
      point: { x: 0, y: 0 },
    });
    const moved = updateGroupWorkbenchV3(start, {
      type: 'PointerMoved',
      pointer: 1,
      point: { x: 600, y: 0 },
    });
    const drawn = groupWorkbenchGraphV3(moved);
    expect(drawn).toEqual(
      updateGroupWorkbenchV3(moved, { type: 'PointerReleased', pointer: 1 }).editor.document.graph,
    );
    expect(groupWorkbenchGraphV3(moved, { canCommitGroupDocumentV3: () => 'Protected' })).toBe(
      before.editor.document.graph,
    );
    if ('extent' in settings) expect(drawn).toBe(before.editor.document.graph);
    else expect(drawn.nodes[1]?.size.width).toBeGreaterThan(400);
  }
});
test('first drag after hydration owns the restored graph once without publishing a revision', () => {
  const restored = structuredClone(init());
  const started = updateGroupWorkbenchV3(restored, {
    type: 'NodeDragStarted',
    id: 'child',
    pointer: 1,
    point: { x: 0, y: 0 },
  });
  if (started.gesture.type !== 'move') throw new Error('Expected a move');
  expect(started.editor.document).toBe(started.gesture.source.document);
  expect(Object.isFrozen(started.editor.document.graph.nodes)).toBe(true);
  expect(started.editor.revision).toBe(0);
  const moved = updateGroupWorkbenchV3(started, {
    type: 'PointerMoved',
    pointer: 1,
    point: { x: 10, y: 20 },
  });
  expect(groupWorkbenchGraphV3(moved).edges).toBe(started.editor.document.graph.edges);
  expect(updateGroupWorkbenchV3(moved, { type: 'GestureCancelled' }).editor).toEqual(
    restored.editor,
  );
});

test('movement guards review the translated descendants in source order and veto atomically', () => {
  const start = updateGroupWorkbenchV3(init(), {
    type: 'NodeDragStarted',
    id: 'g',
    pointer: 2,
    point: { x: 0, y: 0 },
  });
  const source = start.editor.document.graph;
  const seen: string[] = [];
  const policy = {
    canMoveNode: (node: { id: string }, graph: typeof source) => {
      expect(graph).toBe(source);
      seen.push(node.id);
      return null;
    },
  };
  const move = { type: 'PointerMoved' as const, pointer: 2, point: { x: 30, y: 15 } };
  const preview = updateGroupWorkbenchV3(start, move, policy);
  const drawn = groupWorkbenchGraphV3(preview, policy);
  expect(seen).toEqual(['child', 'g']);
  expect(drawn.edges).toBe(source.edges);
  expect(drawn.nodes[0]?.ports).toBe(source.nodes[0]?.ports);
  const locked = {
    canMoveNode: (node: { id: string }) => (node.id === 'child' ? 'Child protected' : null),
  };
  const denied = updateGroupWorkbenchV3(start, move, locked);
  expect(denied.status).toBe('Child protected');
  expect(groupWorkbenchGraphV3(denied, locked)).toBe(source);
  expect(
    updateGroupWorkbenchV3(preview, { type: 'PointerReleased', pointer: 2 }, locked).editor,
  ).toBe(start.editor);
  expect(() =>
    updateGroupWorkbenchV3(start, move, {
      canMoveNode: () => {
        throw new Error('policy failure');
      },
    }),
  ).toThrow('policy failure');
});
