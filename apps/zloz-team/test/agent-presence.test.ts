import { expect, test } from 'bun:test';

import { Schema } from 'effect';

import { agentFocusBadges, peerLabel, worldPosition } from '../src/editor/agent-presence';
import { Peer } from '../src/editor/main';

const decodePeer = Schema.decodeUnknownSync(Peer);
const base = {
  connectionId: 'c',
  actorId: 'a',
  name: 'Ada',
  selection: [],
  cursor: null,
  seenAt: 1,
};

test('a peer from a server without agent fields decodes as a person', () => {
  expect(decodePeer(base)).toMatchObject({ kind: 'person', status: null });
  expect(decodePeer({ ...base, kind: 'agent', status: 'reviewing payments' })).toMatchObject({
    kind: 'agent',
    status: 'reviewing payments',
  });
  expect(() => decodePeer({ ...base, kind: 'robot' })).toThrow();
});

test('the presence list labels agents and never marks one as you', () => {
  const person = { name: 'Ada', kind: 'person', status: null, selection: ['x', 'y'] } as const;
  expect(peerLabel(person, true)).toBe('Ada (you) · 2 selected');
  expect(peerLabel(person, false)).toBe('Ada · 2 selected');
  const agent = { name: 'reviewer', kind: 'agent', status: 'reading', selection: ['x'] } as const;
  expect(peerLabel(agent, true)).toBe('reviewer · agent · reading');
  expect(peerLabel({ ...agent, status: null }, false)).toBe('reviewer · agent');
});

const nodes = [
  { id: 'group', position: { x: 100, y: 200 } },
  { id: 'inner', parentId: 'group', position: { x: 10, y: 20 } },
  { id: 'root', position: { x: 5, y: 6 } },
  { id: 'loop-a', parentId: 'loop-b', position: { x: 1, y: 1 } },
  { id: 'loop-b', parentId: 'loop-a', position: { x: 1, y: 1 } },
  { id: 'orphan', parentId: 'missing', position: { x: 1, y: 1 } },
];

test('world positions add parent offsets and refuse cycles and missing parents', () => {
  const byId = new Map(nodes.map((node) => [node.id, node]));
  expect(worldPosition(byId, byId.get('inner')!)).toEqual({ x: 110, y: 220 });
  expect(worldPosition(byId, byId.get('root')!)).toEqual({ x: 5, y: 6 });
  expect(worldPosition(byId, byId.get('loop-a')!)).toBeNull();
  expect(worldPosition(byId, byId.get('orphan')!)).toBeNull();
});

test('focus badges mark only agent focus, once per node, naming each agent', () => {
  const badges = agentFocusBadges(nodes, [
    { name: 'Ada', kind: 'person', status: null, selection: ['root'] },
    { name: 'reviewer', kind: 'agent', status: null, selection: ['inner', 'inner', 'gone'] },
    { name: 'mapper', kind: 'agent', status: 'mapping', selection: ['inner', 'loop-a'] },
  ]);
  expect(badges).toEqual([
    { nodeId: 'inner', position: { x: 110, y: 220 }, names: 'reviewer, mapper' },
  ]);
});
