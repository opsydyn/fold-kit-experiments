import type { Html } from 'effect/ui/html';

import type { Message } from './message';
import type { Model } from './model';
import { renderWorkbench } from './render-workbench';
import * as tools from './tools';

export function view<M>(model: Model, h: Html.H<M>, send: (message: Message) => M) {
  return renderWorkbench(model, h, send, tools);
}
