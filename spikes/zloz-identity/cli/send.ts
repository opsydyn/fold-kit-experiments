/**
 * HTTP to a local Worker under a virtual hostname: `node:http`, because `fetch` will not
 * send a `Host` header other than the URL's.
 */
import { request } from 'node:http';

export type Reply = { readonly status: number; readonly headers: Headers; readonly body: string };

export const call = (options: {
  readonly connect: { readonly host: string; readonly port: number };
  readonly host: string;
  readonly path: string;
  readonly method?: string;
  readonly body?: string;
}): Promise<Reply> =>
  new Promise((resolve, reject) => {
    const headers = new Headers({ host: options.host });
    if (options.body !== undefined) {
      headers.set('content-type', 'application/json');
      headers.set('content-length', String(Buffer.byteLength(options.body)));
    }
    const outgoing = request(
      {
        host: options.connect.host,
        port: options.connect.port,
        method: options.method ?? 'GET',
        path: options.path,
        headers: Object.fromEntries(headers),
      },
      (incoming) => {
        const chunks: Array<Buffer> = [];
        incoming.on('data', (chunk: Buffer) => chunks.push(chunk));
        incoming.on('end', () => {
          const headers = new Headers();
          for (const [name, value] of Object.entries(incoming.headers)) {
            if (value !== undefined)
              headers.set(name, Array.isArray(value) ? value.join(', ') : value);
          }
          resolve({
            status: incoming.statusCode ?? 0,
            headers,
            body: Buffer.concat(chunks).toString('utf8'),
          });
        });
        incoming.on('error', reject);
      },
    );
    outgoing.on('error', reject);
    if (options.body !== undefined) outgoing.write(options.body);
    outgoing.end();
  });

/** HTTPS to a deployed Worker, by its real hostname. */
export const remote = async (options: {
  readonly host: string;
  readonly path: string;
  readonly method?: string;
  readonly body?: string;
}): Promise<Reply> => {
  const init: RequestInit = { method: options.method ?? 'GET', redirect: 'error' };
  if (options.body !== undefined) {
    init.body = options.body;
    init.headers = { 'content-type': 'application/json' };
  }
  const response = await fetch(`https://${options.host}${options.path}`, init);
  return { status: response.status, headers: response.headers, body: await response.text() };
};
