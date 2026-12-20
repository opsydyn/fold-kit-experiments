import type { ZlozNode } from '@opsydyn/foldkit-zloz';
import type { NativeNodeShell } from '@opsydyn/foldkit-zloz/effect-ui';
import type { Html } from 'effect/ui/html';

import { c4Appearance } from '../appearance/c4';
import { icons as dddIcons } from './ddd';
import { nodeIcon } from './team-icons';
import { hotspotStatus } from './workshop';

export const workshopIcon = {
  'domain-event': 'note-blank',
  command: 'arrow-right',
  actor: 'user',
  policy: 'gear-six',
  hotspot: 'flag',
  'external-system': 'cloud',
  lane: 'stack',
} as const;

export function nodeShell<M>(
  h: Html.H<M>,
  node: ZlozNode,
  selected: boolean,
  team: string,
  iconFailed: boolean,
  onIconFailure: (icon: string) => M,
): NativeNodeShell<M> {
  const architecture = node.architecture;
  const c4 = architecture?.family === 'c4' ? c4Appearance(architecture) : null;
  const hotspot = hotspotStatus(node);
  const type =
    c4?.label ??
    (architecture?.family === 'event-storming'
      ? architecture.role.replaceAll('-', ' ')
      : architecture
        ? architecture.role.replaceAll('-', ' ') +
          (architecture.family === 'ddd' &&
          architecture.role === 'bounded-context' &&
          architecture.subdomain
            ? ' · ' + architecture.subdomain
            : '')
        : null);

  const captioned = architecture?.family === 'event-storming' || architecture?.family === 'ddd';
  const status = hotspot === 'open' ? 'Open question' : 'Resolved';
  return {
    className: selected ? 'shared-node is-selected' : 'shared-node',
    outline: false,
    dataAttributes: {
      'data-architecture': architecture?.family ?? 'untyped',
      'data-ddd-role': architecture?.family === 'ddd' ? architecture.role : undefined,
      'data-workshop-role':
        architecture?.family === 'event-storming' ? architecture.role : undefined,
    },
    title: {
      className: 'shared-node-title',
      description: captioned ? (hotspot ? 'Hotspot. ' + status : (type ?? undefined)) : undefined,
      content: h.lazy(
        drawTitle,
        node,
        team,
        iconFailed,
        onIconFailure,
        c4?.icon,
        captioned ? null : type,
      ),
    },
    // Keep metadata separate from the selection button's visible label. The
    // description supports focus, and the readable caption supports browse
    // mode on platforms that omit aria-description from their native tree.
    body: captioned
      ? h.span.class('workshop-caption').children(
          hotspot
            ? h.span
                .class('workshop-hotspot')
                .attr('data-hotspot-status', hotspot)
                .children(
                  h.span
                    .class('workshop-hotspot-flare')
                    .attrs({ 'data-hotspot-flare': node.id, 'data-hotspot-state': hotspot })
                    .children(),
                  hotspot === 'resolved' ? '✓ ' + status : status,
                )
            : h.span.class('node-type').children(type ?? ''),
        )
      : undefined,
  };
}

function drawTitle<M>(
  h: Html.H<M>,
  node: ZlozNode,
  team: string,
  iconFailed: boolean,
  onIconFailure: (icon: string) => M,
  c4Icon: ReturnType<typeof c4Appearance>['icon'] | undefined,
  type: string | null,
) {
  return h.span
    .class('shared-node-copy')
    .children(
      h.span
        .class('node-name')
        .children(
          nodeIcon(
            h,
            team,
            iconFailed ? undefined : node.icon,
            c4Icon ??
              (node.architecture?.family === 'event-storming'
                ? workshopIcon[node.architecture.role]
                : node.architecture?.family === 'ddd'
                  ? dddIcons[node.architecture.role]
                  : 'cube'),
            onIconFailure,
          ),
          h.span.children(node.label),
        ),
      type && h.span.class('node-type').children(type),
    );
}
