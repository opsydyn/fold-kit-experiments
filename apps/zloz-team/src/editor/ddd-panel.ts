import { dddRelationshipKey, type EditorState } from '@opsydyn/foldkit-zloz';
import { Effect, Schema } from 'effect';
import { Component, Mount } from 'effect/ui';
import { HtmlKeyboard, type Html } from 'effect/ui/html';

import { teamIcon } from '../appearance/icons';
import * as Ddd from './ddd';

const FocusDomainForm = Mount.make('FocusDomainForm', {}, (form: HTMLFormElement) =>
  Effect.sync(() => {
    form.querySelector<HTMLElement>('#ddd-name, #ddd-from')?.focus({ preventScroll: true });
    return Component.noop;
  }),
);

export function panelView<M>(
  h: Html.H<M>,
  panel: Exclude<typeof Ddd.Panel.Type, { _tag: 'Closed' }>,
  editor: EditorState,
  send: (action: Ddd.Action) => M,
  availability: 'ready' | 'busy' | 'offline',
) {
  const draft = panel.draft;
  const saving = panel._tag === 'Saving';
  const changed = (next: Ddd.Draft) => send(Ddd.Action.ChangedDraft({ draft: next }));
  const field = (
    label: string,
    value: string,
    choices: readonly { value: string; label: string }[],
    change: (value: string) => Ddd.Draft,
    id?: string,
  ) =>
    h.label.children(
      label,
      h.select
        .attr('id', id)
        .attr('aria-label', label)
        .attr('aria-describedby', 'ddd-help')
        .value(value)
        .disabled(saving)
        .on('change', ({ value }) => changed(change(value)))
        .children(choices.map((item) => h.option.attr('value', item.value).children(item.label))),
    );
  const inputs = [];
  let hint = '';
  let ready = false;
  if (draft._tag === 'Element') {
    const preview = Ddd.element(editor.graph, draft, 'preview');
    ready = preview.type === 'ready';
    hint =
      preview.type === 'blocked' && draft.name
        ? preview.reason
        : draft.role === 'aggregate'
          ? 'Creates a frame with space for four elements. Choose this aggregate when adding members.'
          : draft.role === 'bounded-context'
            ? 'Connect contexts to show how teams work together.'
            : 'Choose an aggregate to place this element inside its boundary.';
    inputs.push(
      field(
        'Element type',
        draft.role,
        Ddd.elements.map((e) => ({ value: e.role, label: e.label })),
        (value) => {
          const role = Schema.is(Ddd.Role)(value) ? value : draft.role;
          return {
            ...draft,
            role,
            parent: Ddd.canJoin(role) ? draft.parent : '',
            subdomain: role === 'bounded-context' ? draft.subdomain : '',
          };
        },
      ),
    );
    if (draft.role === 'bounded-context')
      inputs.push(
        field(
          'Subdomain',
          draft.subdomain,
          Ddd.Subdomain.literals.map((value) => ({
            value,
            label: value ? value[0]?.toUpperCase() + value.slice(1) : 'Unspecified',
          })),
          (value) => ({ ...draft, subdomain: Schema.is(Ddd.Subdomain)(value) ? value : '' }),
        ),
      );
    if (Ddd.canJoin(draft.role)) {
      const groups = editor.graph.nodes.filter(Ddd.isAggregate);
      const missing = draft.parent && !groups.some((g) => g.id === draft.parent);
      inputs.push(
        field(
          'Place in',
          draft.parent,
          [
            { value: '', label: 'Board' },
            ...(missing ? [{ value: draft.parent, label: 'Removed aggregate' }] : []),
            ...groups.map((g) => ({ value: g.id, label: g.label })),
          ],
          (parent) => ({ ...draft, parent }),
        ),
      );
    }
    inputs.push(
      h.label.children(
        'Name',
        h.input
          .id('ddd-name')
          .attr('type', 'text')
          .attr('autocomplete', 'off')
          .attr('aria-describedby', 'ddd-help')
          .attr('maxlength', '120')
          .attr(
            'placeholder',
            draft.role === 'bounded-context'
              ? 'Orders'
              : draft.role === 'domain-event'
                ? 'Order placed'
                : 'Name in the domain language',
          )
          .value(draft.name)
          .attr('readonly', saving ? '' : undefined)
          .on('input', ({ value }) => changed({ ...draft, name: value })),
      ),
    );
  } else {
    const { sources, rules, targets, edge, alreadyConnected } = Ddd.relationships(editor, draft);
    ready = !!edge;
    const blank = { value: '', label: 'Choose…' };
    inputs.push(
      field(
        'From',
        draft.source,
        [blank, ...sources],
        (source) => Ddd.Draft.Link({ source, pattern: '', target: '' }),
        'ddd-from',
      ),
      field(
        'Relationship',
        draft.pattern,
        [
          blank,
          ...rules.map((r) => ({ value: dddRelationshipKey(r.architecture), label: r.label })),
        ],
        (pattern) => ({ ...draft, pattern, target: '' }),
      ),
      field('To', draft.target, [blank, ...targets], (target) => ({ ...draft, target })),
    );
    const rule = rules.find((r) => dddRelationshipKey(r.architecture) === draft.pattern);
    hint = !sources.length
      ? 'Add a bounded context or a tactical element with an output first.'
      : !draft.source
        ? 'Choose the source of this relationship.'
        : !rules.length
          ? 'Choose a source with an outgoing relationship.'
          : !rule
            ? 'Choose how these elements relate.'
            : alreadyConnected
              ? 'This relationship already exists for every compatible target. Choose a different relationship or source.'
              : !targets.length
                ? 'No available target. Add or choose a different ' +
                  rule.targets.join(' or ').replaceAll('-', ' ') +
                  '.'
                : rule.direction === 'symmetric'
                  ? 'This relationship works both ways.'
                  : 'Direction follows From → To.';
  }
  return h.form
    .class('capture-panel', 'ddd-panel')
    .onMount(FocusDomainForm())
    .attr('aria-label', draft._tag === 'Element' ? 'New DDD element' : 'New DDD relationship')
    .on('submit', send(Ddd.Action.Submitted()), { preventDefault: true })
    .on(
      'keydown',
      HtmlKeyboard.shortcuts([
        { key: 'Escape', whileTyping: true, message: send(Ddd.Action.PressedEscape()) },
      ]),
      { preventDefault: true },
    )
    .children(
      h.strong.children(
        teamIcon(h, draft._tag === 'Element' ? Ddd.icons[draft.role] : 'link'),
        draft._tag === 'Element' ? 'New element' : 'New relationship',
      ),
      ...inputs,
      h.small
        .id('ddd-help')
        .attr('role', 'status')
        .children(
          saving
            ? 'Saving…'
            : availability === 'offline'
              ? 'Reconnect to save. Your draft is still here.'
              : hint,
        ),
      h.div.class('capture-row').children(
        h.button
          .id('ddd-close')
          .attr('type', 'button')
          .disabled(saving)
          .on('click', send(Ddd.Action.Closed()))
          .children(draft._tag === 'Element' && draft.name.trim() ? 'Discard draft' : 'Cancel'),
        h.button
          .attr('type', 'submit')
          .attr('aria-disabled', !ready || saving || availability !== 'ready' ? 'true' : undefined)
          .children(draft._tag === 'Element' ? 'Add element' : 'Connect'),
      ),
    );
}
