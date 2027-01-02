// Copied into the isolated npm consumer by packed-group-browser.mjs.
import assert from 'node:assert/strict';

import {
  createGroupWorkbenchV3,
  updateGroupWorkbenchV3,
  groupWorkbenchGraphV3,
} from '@opsydyn/foldkit-zloz';

import { nativeQualificationFixture } from './src/qualification/fixture.ts';

const initial = createGroupWorkbenchV3(nativeQualificationFixture(1000, true), {
  sessionId: 'multi',
});
for (const roots of [1, 10, 20]) {
  const ids = Array.from({ length: roots }, (_, i) => 'n' + i * 50);
  const start = updateGroupWorkbenchV3(
    { ...initial, selectedNodeIds: ids },
    { type: 'NodeDragStarted', id: 'n0', pointer: 1, point: { x: 0, y: 0 } },
  );
  for (const mode of ['open', 'allowed', 'denied']) {
    const last = 'n' + (roots * 50 - 1);
    const policy =
      mode === 'open'
        ? {}
        : { canMoveNode: (node) => (mode === 'denied' && node.id === last ? 'Locked' : null) };
    const times = [];
    let preview;
    for (let i = 0; i < 23; i++) {
      const begin = performance.now();
      preview = updateGroupWorkbenchV3(
        start,
        { type: 'PointerMoved', pointer: 1, point: { x: 30 + i * 3, y: 0 } },
        policy,
      );
      const graph = groupWorkbenchGraphV3(preview, policy);
      const elapsed = performance.now() - begin;
      if (i >= 3) times.push(elapsed);
      const changed = graph.nodes.filter(
        (n, j) => n.position.x !== initial.editor.document.graph.nodes[j].position.x,
      );
      assert.equal(changed.length, mode === 'denied' ? 0 : roots * 50);
      assert.equal(preview.editor.revision, 0);
    }
    const release = { type: 'PointerReleased', pointer: 1 };
    const locked = updateGroupWorkbenchV3(preview, release, {
      canMoveNode: (node) => (node.id === last ? 'Locked' : null),
    });
    assert.equal(locked.editor, initial.editor);
    const result = updateGroupWorkbenchV3(preview, release, policy);
    assert.equal(result.editor.history.past.length, mode === 'denied' ? 0 : 1);
    assert.deepEqual(result.editor.document.graph, groupWorkbenchGraphV3(preview, policy));
    if (mode !== 'denied')
      assert.deepEqual(
        updateGroupWorkbenchV3(result, { type: 'UndoPressed' }, policy).editor.document,
        initial.editor.document,
      );
    times.sort((a, b) => a - b);
    console.log(
      JSON.stringify({
        roots,
        mode,
        previewMs: Number(((times[9] + times[10]) / 2).toFixed(2)),
        maxMs: Number(times.at(-1).toFixed(2)),
      }),
    );
  }
}
