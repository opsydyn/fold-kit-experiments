import { expect, test } from 'bun:test';

import { Effect } from 'effect';

import { requestParent } from '../src/trace';

const saving = (traceparent?: string) =>
  new Request('https://zloz.test/api/zloz/diagrams/team/board/assessments', {
    method: 'POST',
    headers: traceparent === undefined ? {} : { traceparent },
  });
const trace = '0af7651916cd43dd8448eb211c80319c';
const span = 'b7ad6b7169203331';

test('a request names the span it continues, and work under it joins that trace', async () => {
  const parent = requestParent(saving(`00-${trace}-${span}-01`));
  expect(parent).toMatchObject({ traceId: trace, spanId: span, sampled: true });
  const write = await Effect.runPromise(
    Effect.currentSpan.pipe(Effect.withSpan('zloz.assessment.save', parent ? { parent } : {})),
  );
  expect(write.traceId).toBe(trace);
  expect(write.spanId).not.toBe(span);
});

test('a missing or malformed header gives no parent', () => {
  expect(requestParent(saving())).toBeUndefined();
  for (const header of ['', 'nonsense', `00-${trace}-short-01`, `00-zz-${span}-01`])
    expect(requestParent(saving(header))).toBeUndefined();
});
