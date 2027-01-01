import { afterAll, describe, expect, it } from 'bun:test';
import { execFile, spawn } from 'node:child_process';
import { once } from 'node:events';
import { access, readdir, readFile } from 'node:fs/promises';
import { createServer, type AddressInfo } from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

import { checkGalleryBudget } from './gallery-budget';

const execFileAsync = promisify(execFile);
const maxBuffer = 20 * 1024 * 1024;
const webDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

const delay = (milliseconds: number): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, milliseconds));

const fileExists = (file: string): Promise<boolean> =>
  access(file).then(
    () => true,
    () => false,
  );

const isAddressInfo = (address: string | AddressInfo | null): address is AddressInfo =>
  address !== null && typeof address === 'object';

const findPort = async (): Promise<number> => {
  const server = createServer();
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const address = server.address();
  if (!isAddressInfo(address)) {
    server.close();
    throw new Error('Could not determine a free TCP port for the Astro smoke server.');
  }
  const port = address.port;
  await new Promise<void>((resolve, reject) =>
    server.close((error) => (error ? reject(error) : resolve())),
  );
  return port;
};

// Astro 7 moves `astro dev` into the background when an agent runs it, out of reach of
// `stopDevServer`, and the app's `dev` script passes `--force`, which replaces a dev
// server already running for the app. `--ignore-lock` runs this one in the foreground,
// alongside any other.
const devArguments = (port: number): ReadonlyArray<string> => [
  'astro',
  'dev',
  '--host',
  '127.0.0.1',
  '--port',
  String(port),
  '--ignore-lock',
];

const startDevServer = async (port: number) => {
  const child = spawn('bunx', devArguments(port), {
    cwd: webDir,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let output = '';
  child.stdout?.on('data', (chunk: Buffer) => {
    output += chunk.toString();
  });
  child.stderr?.on('data', (chunk: Buffer) => {
    output += chunk.toString();
  });

  for (let attempt = 0; attempt < 60; attempt += 1) {
    const response = await fetch(`http://127.0.0.1:${port}/greeting?name=Ada&locale=ar`).catch(
      () => undefined,
    );
    if (response !== undefined && response.status < 500) return { child, output };
    await delay(500);
  }

  child.kill('SIGTERM');
  throw new Error(`Astro dev server did not become ready.\n${output.slice(-4000)}`);
};

const stopDevServer = async (child: ReturnType<typeof spawn>): Promise<void> => {
  if (child.exitCode !== null) return;
  const exited = once(child, 'exit');
  child.kill('SIGTERM');
  await Promise.race([exited, delay(3000)]);
  if (child.exitCode === null) child.kill('SIGKILL');
};

const count = (html: string, pattern: string): number => html.split(pattern).length - 1;

const expectEffectUiPage = (html: string, props: string): void => {
  expect(count(html, 'data-effect-ui-root')).toBe(1);
  expect(count(html, 'data-effect-ui-state')).toBe(1);
  expect(html).toContain(props);
  expect(html).not.toContain('data-foldkit-app="app"');
};

describe('Astro page rendering smoke', () => {
  let activeServer: ReturnType<typeof spawn> | undefined;

  afterAll(async () => {
    if (activeServer) await stopDevServer(activeServer);
  });

  it('renders native Effect UI islands in prebuilt pages and request SSR', async () => {
    // `bun test` sets NODE_ENV to "test" and a child inherits it. Astro leaves a set value
    // alone, and Vite then bundles effect/ui's development module, with its checks after
    // every render. Build as a deploy does.
    await execFileAsync('bun', ['run', 'build'], {
      cwd: webDir,
      maxBuffer,
      env: { ...process.env, NODE_ENV: 'production' },
    });
    // cf deploy --prebuilt reads the production Worker and assets from Build Output.
    const output = path.join(webDir, '.cloudflare', 'output', 'v1');
    const build: unknown = await Bun.file(path.join(output, 'config.json')).json();
    expect(build).toMatchObject({ buildContext: { mode: 'production', isPreview: false } });
    const workerDir = path.join(output, 'workers', 'default');
    const worker: unknown = await Bun.file(path.join(workerDir, 'worker.config.json')).json();
    expect(worker).toMatchObject({
      name: 'opsydyn-web',
      compatibilityDate: '2026-12-01',
      observability: { enabled: true },
      manifest: { mainModule: 'entry.mjs' },
      env: { ASSETS: { type: 'assets' }, IMAGES: { type: 'images' }, SESSION: { type: 'kv' } },
    });
    expect(await fileExists(path.join(workerDir, 'bundle', 'entry.mjs'))).toBe(true);
    const assets = path.join(workerDir, 'assets');
    const chunks = path.join(assets, '_astro');
    const development = (
      await Promise.all(
        (await readdir(chunks))
          .filter((name) => name.endsWith('.js'))
          .map(async (name) =>
            // A message only effect/ui's development module holds.
            (await readFile(path.join(chunks, name), 'utf8')).includes('two siblings share the key')
              ? [name]
              : [],
          ),
      )
    ).flat();
    expect(development).toEqual([]);

    expect(await fileExists(path.join(assets, 'index.html'))).toBe(false);
    expect(await fileExists(path.join(assets, 'greeting-static', 'index.html'))).toBe(true);

    checkGalleryBudget(assets);
    const staticHtml = await readFile(path.join(assets, 'greeting-static', 'index.html'), 'utf8');
    expectEffectUiPage(staticHtml, '{"name":"static astronaut","locale":"en"}');
    expect(staticHtml).toContain('<html lang="en" dir="ltr">');
    expect(staticHtml).toContain('<title>Hello, static astronaut! — Astro + Effect UI</title>');
    expect(staticHtml).toContain(
      '<link rel="canonical" href="https://opsydyn-web.opsydyn.workers.dev/greeting"',
    );
    expect(staticHtml).toContain('property="og:url"');
    expect(staticHtml).toContain('Hello, static astronaut!');

    const port = await findPort();
    const server = await startDevServer(port);
    activeServer = server.child;

    await Promise.resolve()
      .then(async () => {
        const response = await fetch(`http://127.0.0.1:${port}/greeting?name=Ada&locale=ar`);
        expect(response.ok).toBe(true);
        const requestHtml = await response.text();
        expectEffectUiPage(requestHtml, '{"name":"Ada","locale":"ar"}');
        expect(requestHtml).toContain('<html lang="ar" dir="rtl">');
        expect(requestHtml).toContain('<title>مرحبا، Ada! — Astro + Effect UI</title>');
        expect(requestHtml).toContain('مرحبا، Ada!');
        expect(requestHtml).toContain('canonical');
        expect(requestHtml).toContain('og:url');

        const stateflowResponse = await fetch(`http://127.0.0.1:${port}/stateflow`);
        expect(stateflowResponse.ok).toBe(true);
        const stateflowHtml = await stateflowResponse.text();
        expect(count(stateflowHtml, 'data-effect-ui-root')).toBe(1);
        expect(count(stateflowHtml, 'data-effect-ui-state')).toBe(1);
        expect(stateflowHtml).toContain('<title>Stateflow Observatory — Loading</title>');
        expect(stateflowHtml).toContain('Current state: Loading');
        expect(stateflowHtml).toContain('aria-label="Request diagnostics state graph"');
        expect(stateflowHtml).toContain('Recorded events');
        expect(stateflowHtml).toContain('Select an event to inspect its recorded facts.');
        expect(stateflowHtml).toContain('Outcome</th>');
        expect(stateflowHtml).toContain('client="load"');

        const agentResponse = await fetch(`http://127.0.0.1:${port}/agent-analysis`);
        expect(agentResponse.ok).toBe(true);
        const agentHtml = await agentResponse.text();
        expectEffectUiPage(agentHtml, 'Ready for analysis');
        expect(agentHtml).toContain('data-astro-transition-persist="agent-analysis"');

        const chartsResponse = await fetch(`http://127.0.0.1:${port}/charts`);
        expect(chartsResponse.ok).toBe(true);
        const chartsHtml = await chartsResponse.text();
        // Every chart is an island: 41 spec charts hydrate on interaction, 7 when seen.
        expect(count(chartsHtml, '<div data-effect-ui-root>')).toBe(48);
        expect(count(chartsHtml, 'data-effect-ui-state')).toBe(48);
        expect(count(chartsHtml, 'client="interaction"')).toBe(41);
        expect(count(chartsHtml, 'client="visible"')).toBe(7);
        expect(count(chartsHtml, 'client="load"')).toBe(0);
        expect(count(chartsHtml, 'data-foldkit-island')).toBe(0);
        expect(count(chartsHtml, 'data-foldkit-app')).toBe(0);
        expect(count(chartsHtml, 'data-phyllotaxis-viewport')).toBe(1);

        const stateflowLinks: string[] = [];
        new HTMLRewriter()
          .on('nav a[href="/stateflow"]', {
            element: () => {
              stateflowLinks.push('navigation');
            },
          })
          .on('main a[href="/stateflow"]', {
            element: () => {
              stateflowLinks.push('dashboard');
            },
          })
          .transform(chartsHtml);
        expect(stateflowLinks).toEqual(['navigation', 'dashboard']);
      })
      .finally(async () => {
        await stopDevServer(server.child);
        activeServer = undefined;
      });
  }, 120_000);
});
