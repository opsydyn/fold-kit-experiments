import { greetLayer } from './apps/greeter/main';
import { islands } from './islands';

export default islands.clientRuntime({
  layer: greetLayer,
  fallback: (_failure, h) => h.p('Compat fallback'),
});
