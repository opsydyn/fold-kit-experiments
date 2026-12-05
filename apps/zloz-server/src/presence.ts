import * as Cloudflare from '@alchemy.run/cloudflare';
import { Clock, Effect } from 'effect';

export interface DiagramPeer {
  readonly connectionId: string;
  readonly actorId: string;
  readonly name: string;
  /** ADR 0136: agents appear beside people, never as them. */
  readonly kind: 'person' | 'agent';
  /** An agent's short account of what it is doing; always null for a person. */
  readonly status: string | null;
  readonly selection: readonly string[];
  readonly cursor: { readonly x: number; readonly y: number } | null;
  readonly seenAt: number;
}

export const presenceTtlMs = 15_000;
export const presenceCapacity = 32;
/** Agents may hold at most this many of the 32 places, so they cannot crowd people out. */
export const agentPresenceCapacity = 8;

/** Pure admission: drops expired peers, then admits or refreshes `peer` within capacity. */
export function admitPeer(
  peers: ReadonlyMap<string, DiagramPeer>,
  peer: Omit<DiagramPeer, 'seenAt'>,
  now: number,
): Map<string, DiagramPeer> {
  const next = new Map([...peers].filter(([, item]) => now - item.seenAt < presenceTtlMs));
  const key = `${peer.actorId}:${peer.connectionId}`;
  const agents = [...next.values()].filter((item) => item.kind === 'agent').length;
  const admitted =
    next.has(key) ||
    (next.size < presenceCapacity && (peer.kind !== 'agent' || agents < agentPresenceCapacity));
  if (admitted) next.set(key, { ...peer, seenAt: now });
  return next;
}
export const livePeers = (peers: ReadonlyMap<string, DiagramPeer>, now: number) =>
  [...peers.values()].filter((item) => now - item.seenAt < presenceTtlMs);

/** Constructed per DO instance, never a module-level mutable peer collection. */
const presenceInstance = Effect.sync(() => {
  let peers = new Map<string, DiagramPeer>();
  return {
    heartbeat: (peer: Omit<DiagramPeer, 'seenAt'>) =>
      Effect.gen(function* () {
        const now = yield* Clock.currentTimeMillis;
        peers = admitPeer(peers, peer, now);
        return livePeers(peers, now);
      }),
    /** A read that announces nothing, for agents checking who else is at work. */
    peers: () =>
      Effect.gen(function* () {
        const now = yield* Clock.currentTimeMillis;
        return livePeers(peers, now);
      }),
  };
});
/** Volatile per-diagram data. Restart and TTL both remove it; never stored in SQL. */
export class DiagramPresence extends Cloudflare.DurableObject<DiagramPresence>()(
  'ZlozDiagramPresenceV1',
  Effect.sync(() => presenceInstance),
) {}
