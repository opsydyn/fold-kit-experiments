import { createEditor, type ZlozGraph } from '@opsydyn/foldkit-zloz';

import * as Ddd from '../src/editor/ddd';

export const empty: ZlozGraph = { nodes: [], edges: [] };
export function add(
  graph: ZlozGraph,
  role: Ddd.Role,
  name: string,
  parent = '',
  subdomain: Ddd.Subdomain = '',
) {
  const draft = Ddd.Draft.Element({ role, name, parent, subdomain });
  const result = Ddd.element(graph, draft, name);
  if (result.type === 'blocked') throw Error(result.reason);
  return { ...graph, nodes: [...graph.nodes, result.node] };
}

export function orderBoard() {
  let graph = add(
    add(empty, 'bounded-context', 'Orders', '', 'core'),
    'bounded-context',
    'Billing',
    '',
    'supporting',
  );
  graph = add(graph, 'aggregate', 'Order boundary');
  graph = add(graph, 'aggregate-root', 'Order', 'Order boundary');
  graph = add(graph, 'entity', 'Line item', 'Order boundary');
  graph = add(graph, 'domain-event', 'Order placed');
  graph = add(graph, 'value-object', 'Price', 'Order boundary');
  graph = add(graph, 'value-object', 'Order number', 'Order boundary');
  graph = add(graph, 'repository', 'Order store');
  graph = add(graph, 'domain-service', 'Checkout');
  graph = add(graph, 'read-model', 'Order history');
  const editor = createEditor(graph);
  const sources = Ddd.relationships(editor, Ddd.link()).sources;
  const link = (from: string, pattern: string, to: string) => {
    const draft = Ddd.Draft.Link({
      source: sources.find((s) => s.nodeLabel === from)!.value,
      pattern,
      target: '',
    });
    const target = Ddd.relationships(editor, draft).targets.find((t) => t.nodeLabel === to)!.value;
    const edge = Ddd.relationships(editor, { ...draft, target }).edge;
    if (!edge) throw Error(pattern);
    return { ...edge, id: pattern };
  };
  return {
    ...graph,
    edges: [
      link('Orders', 'strategic:customer-supplier', 'Billing'),
      link('Order', 'tactical:emits', 'Order placed'),
      link('Order store', 'tactical:persists', 'Order'),
      link('Checkout', 'tactical:uses', 'Order store'),
      link('Order placed', 'tactical:feeds', 'Order history'),
      link('Order', 'tactical:contains', 'Line item'),
      link('Line item', 'tactical:references', 'Price'),
    ],
  };
}
