// The native Playwright and local process lifetimes require finally cleanup.
/* oxlint-disable linteffect/no-try-catch */
import { expect, test } from 'bun:test';
import assert from 'node:assert/strict';
import { openSync, closeSync } from 'node:fs';
import { mkdir, readFile, readdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { Actor, Fixture } from '@opsydyn/zloz-server/test/fixture-contract';
import { Schema } from 'effect';
import { chromium, type Browser, type Locator, type WebSocketRoute } from 'playwright';
import { expect as playwrightExpect } from 'playwright/test';

import type { RoomView } from '../src/questmancer/contracts';
import { stopLocalStack } from '../tools/stop-local-stack';
import { stackFailure } from './stack-log';

const port = () => {
  const server = Bun.serve({ port: 0, hostname: '127.0.0.1', fetch: () => new Response() });
  const port = server.port;
  server.stop(true);
  return port;
};

const localOutbox = new URL('../.alchemy/local/email/text/', import.meta.url).pathname;
const localMessages = () => readdir(localOutbox).catch(() => []);
const inspectorEnabled = process.env.PUBLIC_QUESTMANCER_DEVTOOLS === '1';
const interactive = inspectorEnabled && process.env.ZLOZ_QUESTMANCER_INSPECTOR_INTERACTIVE === '1';
const inspectorFrame = 'iframe[title="Effect UI inspector"]';
// The stack alone has taken most of a minute to answer on a CI runner, so its start gets
// two minutes and the test four: a limit at what it measures fails a healthy run.
const fixtureTimeout = interactive ? 2_147_483_647 : 240_000;
// Browser action timeouts do not cover assertions. A cold dev-server reload can delay hydration.
const browserExpect = playwrightExpect.configure({ timeout: 25_000 });

async function runQuestmancer() {
  const appPort = port();
  const fixturePort = port();
  const origin = `http://localhost:${appPort}`;
  const key = crypto.randomUUID();
  const log = join(tmpdir(), `questmancer-teams-${key}.log`);
  const fd = openSync(log, 'a', 0o600);
  const child = Bun.spawn([process.execPath, 'tools/dev.ts', '--config', 'test/alchemy.run.ts'], {
    cwd: new URL('..', import.meta.url).pathname,
    detached: true,
    stdin: 'ignore',
    stdout: fd,
    stderr: fd,
    env: {
      ...process.env,
      ZLOZ_PORT: String(appPort),
      ZLOZ_ORIGIN: origin,
      ZLOZ_FIXTURE_PORT: String(fixturePort),
      ZLOZ_FIXTURE_KEY: key,
      ZLOZ_BACKEND_PORT: String(port()),
      ZLOZ_OPERATIONS_PORT: String(port()),
      ZLOZ_QUESTMANCER_PORT: String(port()),
      ZLOZ_LOCAL_STAGE: `test-${key}`,
      ZLOZ_QUESTMANCER: 'true',
      ZLOZ_QUESTMANCER_PREVIEW: 'true',
      ZLOZ_EMAIL_SIGN_IN_TEAM: '*',
      ZLOZ_EMAIL_SIGN_IN_FROM: 'qa@example.test',
      GOOGLE_CLIENT_ID: '',
      GOOGLE_CLIENT_SECRET: '',
    },
  });
  closeSync(fd);
  let stopped = false;
  let openBrowser: Browser | undefined;
  const interrupt = () => {
    stopped = true;
    void openBrowser?.close().catch(() => undefined);
  };
  const receive: NodeJS.MessageListener = (message) => {
    if (message === 'questmancer-stop') interrupt();
  };
  const launchedByInspector = inspectorEnabled && process.connected === true;
  if (launchedByInspector) {
    process.on('message', receive);
    process.send?.('questmancer-ready');
  }
  try {
    const deadline = Date.now() + 120_000;
    while (true) {
      if (stopped) return;
      if (child.exitCode !== null || Date.now() > deadline) {
        const why = child.exitCode === null ? 'did not answer in two minutes' : 'exited';
        throw await stackFailure(log, why);
      }
      const [check, fixture] = await Promise.all([
        fetch(origin + '/api/zloz/session', { signal: AbortSignal.timeout(2_000) }).catch(
          () => null,
        ),
        fetch(`http://localhost:${fixturePort}`, { signal: AbortSignal.timeout(2_000) }).catch(
          () => null,
        ),
      ]);
      if (check?.status === 200 && fixture?.status === 403) break;
      await Bun.sleep(250);
    }
    const seeded = await fetch(`http://localhost:${fixturePort}/seed`, {
      method: 'POST',
      headers: { authorization: `Bearer ${key}` },
    });
    expect(seeded.status).toBe(200);
    const party = Schema.decodeUnknownSync(Fixture)(await seeded.json());
    const team = '/app/' + party.organizationId;
    const lobby = team + '/questmancer';
    const api = lobby + '/api/';
    const form = (path: string, cookie: string, fields: Record<string, string>) =>
      fetch(origin + path, {
        method: 'POST',
        redirect: 'manual',
        headers: { cookie, origin, 'content-type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams(fields),
      });
    const read = (path: string, cookie: string) => fetch(origin + path, { headers: { cookie } });
    const upgrade = (cookie: string, from = origin) =>
      fetch(origin + api + 'live', { headers: { cookie, origin: from, upgrade: 'websocket' } });
    const write = (action: string, cookie: string, payload: Schema.Json, from = origin) =>
      fetch(origin + api + action, {
        method: 'POST',
        headers: {
          cookie,
          origin: from,
          'content-type': 'application/json',
          'x-quest-user': party.owner.userId,
        },
        body: JSON.stringify(payload),
      });
    const newPlayer = async (name: string) => {
      const response = await fetch(`http://localhost:${fixturePort}/new-user`, {
        method: 'POST',
        headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
        body: JSON.stringify({ name, verified: true, google: true }),
      });
      expect(response.status).toBe(200);
      return Schema.decodeUnknownSync(Actor)(await response.json());
    };
    const labels = ['Mira', 'Brasswick', 'Wicket'];
    const [mira, brasswick, wicket] = await Promise.all([
      newPlayer('mira-player'),
      newPlayer('brasswick-player'),
      newPlayer('wicket-player'),
    ]);
    const actors = [mira, brasswick, wicket];
    expect((await read(api + 'room', party.outsider.cookie)).status).toBe(404);
    const anonymous = await fetch(origin + lobby, { redirect: 'manual' });
    expect(anonymous.headers.get('location')).toBe('/login?returnTo=' + encodeURIComponent(lobby));

    if (stopped) return;
    const browser = await chromium.launch({ headless: !interactive });
    openBrowser = browser;
    try {
      if (stopped) return;
      const open = async (cookie: string) => {
        const context = await browser.newContext({ viewport: { width: 1360, height: 900 } });
        context.setDefaultTimeout(12_000);
        const split = cookie.indexOf('=');
        await context.addCookies([
          { name: cookie.slice(0, split), value: cookie.slice(split + 1), url: origin },
        ]);
        const page = await context.newPage();
        await page.goto(origin + '/app');
        return page;
      };
      const dm = await open(party.owner.cookie);
      const shotDir = process.env.ZLOZ_QUESTMANCER_EVIDENCE;
      if (shotDir) await mkdir(shotDir, { recursive: true });
      const capture = async (locator: Locator, name: string) => {
        if (shotDir) await locator.screenshot({ path: join(shotDir, name + '.png') });
      };
      await capture(dm.getByRole('region', { name: 'Questmancer' }), 'dashboard');
      const previewPath = lobby + '/preview';
      const signedOut = await fetch(origin + previewPath, { redirect: 'manual' });
      expect(signedOut.status).toBe(303);
      expect(signedOut.headers.get('location')).toBe(
        '/login?returnTo=' + encodeURIComponent(previewPath),
      );
      expect((await read(previewPath, party.editor.cookie)).status).toBe(404);
      expect((await read(previewPath, party.viewer.cookie)).status).toBe(404);
      expect((await read(previewPath, party.outsider.cookie)).status).toBe(404);
      const ownerPreview = await read(previewPath, party.owner.cookie);
      expect(ownerPreview.status).toBe(200);
      expect(ownerPreview.headers.get('cache-control')).toBe('private, no-store');
      const previewHtml = await ownerPreview.text();
      expect(/<h1[^>]*>The Moonwell Observatory<\/h1>/.test(previewHtml)).toBe(true);
      expect(previewHtml.includes('data-flow-readonly="true"')).toBe(true);
      expect(previewHtml.match(/class="sprite-art"/g)).toHaveLength(4);
      const backdropPath = previewPath + '?art=backdrop';
      const backdrop = await read(backdropPath, party.owner.cookie);
      expect(backdrop.status).toBe(200);
      expect(backdrop.headers.get('content-type')).toBe('image/png');
      expect(backdrop.headers.get('cache-control')).toBe('private, no-store');
      expect((await backdrop.arrayBuffer()).byteLength).toBeGreaterThan(0);
      expect((await read(backdropPath, party.viewer.cookie)).status).toBe(404);

      expect((await form(previewPath, party.owner.cookie, { action: 'host' })).status).toBe(405);
      expect((await read(api + 'room', party.owner.cookie)).status).toBe(404);
      const surfaceRequests: string[] = [];
      const rememberSurfaceRequest = (request: import('playwright').Request) => {
        if (new URL(request.url()).pathname.startsWith(api)) surfaceRequests.push(request.url());
      };
      dm.on('request', rememberSurfaceRequest);
      await dm.getByRole('link', { name: 'Preview Moonwell', exact: true }).click();
      await browserExpect(
        dm.getByRole('heading', { name: 'The Moonwell Observatory', exact: true }),
      ).toBeVisible();
      await browserExpect(dm.getByText('Read-only preview', { exact: true })).toBeVisible();
      await browserExpect(dm.locator(inspectorFrame)).toHaveCount(0);
      await browserExpect(
        dm.getByRole('region', { name: 'The Moonwell Observatory tabletop' }),
      ).toHaveAccessibleDescription(
        'Drag the scene to pan. Scroll or use the zoom buttons to zoom.',
      );
      await browserExpect(dm.getByRole('button', { name: 'Reveal room', exact: true })).toHaveCount(
        0,
      );
      await browserExpect(dm.getByRole('link', { name: 'Ledger', exact: true })).toHaveCount(0);
      await dm.waitForFunction(() => {
        const background = document.querySelector<HTMLImageElement>('.scene-art');
        const sprites = Array.from(document.querySelectorAll<HTMLImageElement>('.sprite-art'));
        return (
          background?.complete &&
          background.naturalWidth === 1024 &&
          sprites.length === 4 &&
          sprites.every((image) => image.complete && image.naturalWidth > 0)
        );
      });
      const artwork = dm.locator('.scene-art');
      await browserExpect(
        dm.locator('astro-island:not([ssr])').filter({ has: artwork }),
      ).toHaveCount(1);
      await dm.getByRole('button', { name: 'Fit scene', exact: true }).click();
      const fitted = await artwork.evaluate((node) => getComputedStyle(node).transform);
      await dm.getByRole('button', { name: 'Zoom in', exact: true }).press('Enter');
      await browserExpect
        .poll(() => artwork.evaluate((node) => getComputedStyle(node).transform))
        .not.toBe(fitted);
      const zoomed = await artwork.evaluate((node) => getComputedStyle(node).transform);
      const board = await dm.locator('.scene-board').boundingBox();
      assert(board, 'The preview board is missing');
      await dm.mouse.move(board.x + 80, board.y + 100);
      await dm.mouse.down();
      await dm.mouse.move(board.x + 130, board.y + 125, { steps: 5 });
      await dm.mouse.up();
      await browserExpect
        .poll(() => artwork.evaluate((node) => getComputedStyle(node).transform))
        .not.toBe(zoomed);
      const panned = await artwork.evaluate((node) => getComputedStyle(node).transform);
      await dm.mouse.wheel(0, -120);
      await browserExpect
        .poll(() => artwork.evaluate((node) => getComputedStyle(node).transform))
        .not.toBe(panned);
      await dm.getByRole('button', { name: 'Fit scene', exact: true }).click();
      await capture(dm.getByRole('main'), 'owner-preview');
      expect(surfaceRequests).toEqual([]);
      dm.off('request', rememberSurfaceRequest);
      expect((await read(api + 'room', party.owner.cookie)).status).toBe(404);

      await dm.goto(origin + team);
      await dm.getByRole('link', { name: 'Team settings' }).click();
      await dm.getByRole('link', { name: 'Invitations' }).click();
      const invite = async (email: string) => {
        await dm.getByLabel('Email address').fill(email);
        await dm
          .getByRole('region', { name: 'Invite a teammate' })
          .getByRole('combobox')
          .selectOption('viewer');
        await dm.getByRole('button', { name: 'Create invitation link' }).click();
        return dm.getByRole('textbox', { name: 'Invitation link for ' + email }).inputValue();
      };
      for (const seat of ['brasswick', 'wicket']) {
        const email = 'qa+' + key + '-' + seat + '@example.test';
        const page = await browser.newPage();
        await page.goto(await invite(email));
        await browserExpect(
          page.getByRole('heading', { name: 'Sign in to review your invitation' }),
        ).toBeVisible();
        await browserExpect(page.getByRole('button', { name: 'Continue with Google' })).toHaveCount(
          0,
        );
        await page.getByRole('link', { name: 'Continue with email' }).press('Enter');
        await browserExpect(page.getByLabel('Email address')).toBeFocused();
        await page.getByLabel('Email address').fill(email);
        const existing = new Set(await localMessages());
        await page.getByRole('button', { name: 'Send a code', exact: true }).click();
        await browserExpect(page.getByLabel('Six-digit code')).toBeFocused();
        const newMessages = async () =>
          (await localMessages()).filter((file) => !existing.has(file));
        await browserExpect.poll(newMessages).toHaveLength(1);
        const [file] = await newMessages();
        assert(file);
        const message = await Bun.file(join(localOutbox, file)).text();
        const code = /Your Teams sign-in code is (\d{6})/.exec(message)?.[1];
        assert(code, 'The local email contains a sign-in code');
        await page.getByLabel('Six-digit code').fill(code);
        await page.getByRole('button', { name: 'Sign in', exact: true }).click();
        await browserExpect(page.getByText('You can view and export boards.')).toBeVisible();
        await page.getByRole('button', { name: 'Accept invitation', exact: true }).press('Enter');
        await browserExpect(page).toHaveURL(origin + team);
        await browserExpect(page.getByText('Your role: viewer')).toBeVisible();
        await page.close();
      }
      const invitedPages = [];
      for (const actor of actors) {
        const link = await invite(actor.email);
        const page = await open(actor.cookie);
        await page.goto(link);
        if (actor === mira) await capture(page.getByRole('main'), 'player-invitation');
        await page.getByRole('button', { name: 'Accept invitation', exact: true }).click();
        await browserExpect(page).toHaveURL(origin + team);
        await browserExpect(page.getByText('Your role: viewer')).toBeVisible();
        invitedPages.push(page);
      }
      await dm.goto(origin + '/app');
      await dm.getByRole('link', { name: 'Host Moonwell', exact: true }).click();
      await dm.getByLabel('Mira', { exact: true }).selectOption(mira.userId);
      await dm.getByLabel('Brasswick', { exact: true }).selectOption(brasswick.userId);
      await dm.getByLabel('Wicket', { exact: true }).selectOption(wicket.userId);
      await capture(dm.getByRole('main'), 'dm-assign-seats');
      const livePath = (url: URL) => url.pathname === api + 'live';
      const stateReads = new Map<string, number>();
      const connected = new Set<string>();
      const playerFrames: string[] = [];
      for (const [index, page] of [dm, ...invitedPages].entries()) {
        const id = String(index);
        page.on('request', (request) => {
          const path = new URL(request.url()).pathname;
          if (path === api + 'room' || path === api + 'party-ledger') {
            const read = id + path;
            stateReads.set(read, (stateReads.get(read) ?? 0) + 1);
          }
        });
        page.on('websocket', (socket) => {
          if (!livePath(new URL(socket.url()))) return;
          connected.add(id);
          if (index === 1 || index === 2)
            socket.on('framereceived', ({ payload }) => playerFrames.push(String(payload)));
        });
      }
      const miraPage = invitedPages[0]!;
      let dropMiraReveal = false;
      let missedMiraReveal = false;
      await miraPage.routeWebSocket(livePath, (socket) => {
        socket.connectToServer().onMessage((message) => {
          if (dropMiraReveal && message === 'room') {
            dropMiraReveal = false;
            missedMiraReveal = true;
            return;
          }
          socket.send(message);
        });
      });

      let wicketRoute: WebSocketRoute | undefined;
      let wicketDisconnected = false;
      let wicketConnections = 0;
      const wicketPage = invitedPages[2]!;
      await wicketPage.routeWebSocket(livePath, (socket) => {
        if (wicketDisconnected) return socket.close({ code: 1012 });
        wicketRoute = socket;
        wicketConnections++;
        socket.connectToServer();
      });
      expect(
        (
          await form(lobby, party.owner.cookie, {
            action: 'host',
            mira: mira.userId,
            brasswick: mira.userId,
            wicket: wicket.userId,
          })
        ).status,
      ).toBe(400);
      await dm.getByRole('button', { name: 'Host Moonwell', exact: true }).click();
      await browserExpect(
        dm.getByRole('heading', { name: 'Next room', exact: true }),
      ).toBeVisible();
      const dmTable = await read(lobby + '/table', party.owner.cookie);
      expect(dmTable.status).toBe(200);
      expect(dmTable.headers.get('cache-control')).toBe('private, no-store');
      const initialTable = await dmTable.text();
      expect(initialTable.includes('Questmancer · DM')).toBe(true);
      expect(initialTable.includes('data-flow-surface="aurora-gate-live"')).toBe(true);
      expect(initialTable.includes('Fit scene')).toBe(true);
      expect(initialTable.includes('<title>The Aurora Gate · Questmancer</title>')).toBe(true);
      expect((await read(api + 'room', wicket.cookie)).status).toBe(403);
      expect((await upgrade(wicket.cookie)).status).toBe(403);
      expect((await upgrade(party.owner.cookie, 'https://unrelated.invalid')).status).toBe(403);
      expect((await upgrade(party.outsider.cookie)).status).toBe(404);
      expect((await read(team, party.viewer.cookie)).status).toBe(200);
      expect((await read(lobby, party.viewer.cookie)).status).toBe(404);
      expect((await read(api + 'party-ledger', party.viewer.cookie)).status).toBe(404);
      expect((await write('host', party.editor.cookie, [])).status).toBe(404);

      const pages = invitedPages;
      for (const [index, page] of pages.entries()) {
        const joinParty = page.getByRole('link', { name: 'Join party', exact: true });
        // A cold Vite reload can interrupt navigation. Retry only the read-only trip home.
        await browserExpect(async () => {
          if (page.url() === origin + team) {
            await page
              .getByRole('link', { name: 'Your teams', exact: true })
              .click({ timeout: 5_000 });
          }
          await browserExpect(joinParty).toBeVisible({ timeout: 5_000 });
        }).toPass({ timeout: 25_000 });
        await joinParty.click();
        // Let the dev server finish loading the lobby before submitting its native form.
        await page.waitForLoadState('networkidle');
        await page.getByRole('button', { name: 'Join party', exact: true }).click();
        await browserExpect(page).toHaveURL(origin + lobby + '/table');
        await browserExpect(
          page.getByText('You control ' + labels[index] + '.', { exact: false }),
        ).toBeVisible();
      }
      if (interactive) {
        await Promise.all(
          [dm, ...pages].map((page) =>
            browserExpect(
              page
                .frameLocator(inspectorFrame)
                .getByRole('button', { name: 'Pick an element on the page' }),
            ).toBeVisible(),
          ),
        );
        const closed = dm.waitForEvent('close', { timeout: 0 });
        await dm.bringToFront();
        console.log('Questmancer inspector ready. The DM and three players are signed in locally.');
        console.log('Reveal a room in the DM window, then use Pick on a player’s room heading.');
        console.log('Close the DM window or press Ctrl+C to stop the fixture.');
        await closed;
        return;
      }
      await browserExpect.poll(() => [...connected].filter((id) => id !== '3').length).toBe(3);
      await browserExpect.poll(() => wicketConnections).toBe(1);
      const readsBySeat = () =>
        [0, 1, 2, 3].map((seat) => ({
          room: stateReads.get(seat + api + 'room') ?? 0,
          ledger: stateReads.get(seat + api + 'party-ledger') ?? 0,
        }));
      await browserExpect
        .poll(() =>
          readsBySeat().every(({ room, ledger }, seat) => room > 0 && (seat === 0 || ledger > 0)),
        )
        .toBe(true);
      // Opening the fixture tabs can trigger the same one-second reconnect as regaining focus.
      await Bun.sleep(1_500);
      const settledReads = readsBySeat();
      expect(settledReads[0]?.ledger).toBe(0);
      await Bun.sleep(12_000);
      expect(readsBySeat()).toEqual(settledReads);

      expect(
        (await write('move', mira.cookie, { id: 'wicket', x: 500, y: 500, expected: 0 })).status,
      ).toBe(403);
      expect(
        (
          await write(
            'move',
            mira.cookie,
            { id: 'mira', x: 500, y: 500, expected: 0 },
            'https://unrelated.invalid',
          )
        ).status,
      ).toBe(403);
      await Promise.all(
        pages.map((page, index) =>
          page
            .getByRole('button', { name: 'Select ' + labels[index], exact: true })
            .press('ArrowRight'),
        ),
      );
      await browserExpect
        .poll(async () => {
          // SAFETY: The authenticated room endpoint returns a RoomView.
          const state = (await (await read(api + 'room', party.owner.cookie)).json()) as RoomView;
          return state.tokens
            .filter((token) => token.positionVersion === 1)
            .map((token) => token.label);
        })
        .toEqual(labels);
      await browserExpect.poll(() => playerFrames).toEqual(Array(6).fill('room'));

      await dm.getByLabel('Room name').fill('The Moonwell Observatory');
      await dm.getByLabel('Describe the backdrop').fill('A moonlit telescope');
      await dm.getByRole('button', { name: 'Prepare sample backdrop', exact: true }).click();
      const preview = dm.getByRole('img', {
        name: 'Draft backdrop for The Moonwell Observatory',
      });
      await browserExpect(preview).toBeVisible({ timeout: 25_000 });
      const draftPath = await preview.getAttribute('src');
      expect(draftPath).toContain('/preview/');
      const draftId = draftPath!.split('/').at(-1) ?? '';
      expect(draftId).toMatch(/^[0-9a-f-]{36}$/);
      // SAFETY: The DM job endpoint returns the identified job and its stored asset identifier.
      const job = (await (await read(api + 'jobs/' + draftId, party.owner.cookie)).json()) as {
        assetId: string;
      };
      for (const actor of actors) {
        expect((await read(draftPath!, actor.cookie)).status).toBe(404);
        expect((await read(api + 'assets/' + job.assetId, actor.cookie)).status).toBe(404);
      }
      expect(
        (await write('reveal', wicket.cookie, { id: draftId, style: 'generated' })).status,
      ).toBe(403);
      await browserExpect(
        pages[0]!.getByRole('heading', { name: 'The Aurora Gate', exact: true }),
      ).toBeVisible();
      await dm.waitForFunction(() => {
        const image = document.querySelector<HTMLImageElement>('.backdrop-draft img');
        return image?.complete && image.naturalWidth === 1024;
      });
      await capture(dm.locator('.backdrop-draft'), 'dm-backdrop-preview');
      expect(playerFrames).toHaveLength(6);
      const beforeReveal = wicketRoute;
      assert(beforeReveal, 'Wicket has an active room socket');
      wicketDisconnected = true;
      await beforeReveal.close({ code: 1012 });
      await browserExpect(wicketPage.getByText('Reconnecting to the room…')).toBeVisible();
      await capture(wicketPage.getByRole('main'), 'player-reconnecting');
      dropMiraReveal = true;
      const miraDocument = await miraPage.evaluate(() => performance.timeOrigin);
      await dm.getByRole('button', { name: 'Reveal room', exact: true }).click();
      await browserExpect(dm).toHaveTitle('The Moonwell Observatory · Questmancer');
      await browserExpect(
        pages[1]!.getByRole('heading', { name: 'The Moonwell Observatory', exact: true }),
      ).toBeVisible();
      const brasswickPage = pages[1]!;
      const inspector = brasswickPage.frameLocator(inspectorFrame);
      if (inspectorEnabled) {
        await inspector.getByRole('button', { name: 'Pick an element on the page' }).click();
        await brasswickPage
          .getByRole('heading', { name: 'The Moonwell Observatory', exact: true })
          .click();
        await browserExpect(
          inspector
            .getByRole('navigation', { name: 'Path of the instance' })
            .getByRole('button', { name: 'QuestmancerTable', pressed: true }),
        ).toBeVisible();
        await inspector
          .getByRole('button', { name: /ObservedRoom/ })
          .first()
          .click();
        await inspector.getByRole('tab', { name: 'Message', exact: true }).click();
        await browserExpect(inspector.getByText(/From Subscription QuestmancerRoom/)).toBeVisible();
        await inspector.getByRole('tab', { name: /^Model/ }).click();
        const model = inspector.getByRole('tabpanel', { name: /^Model/ });
        await model.getByRole('button', { name: /^connection(?:,|$)/ }).click();
        await model.getByRole('button', { name: /^room(?:,|$)/ }).click();
        await model.getByRole('button', { name: /^backdrop(?:,|$)/ }).click();
        const title = model.locator('[data-change="changed"]').filter({ hasText: /^title/ });
        await browserExpect(title.locator('del')).toHaveText('"The Aurora Gate"');
        await browserExpect(title.locator('ins')).toHaveText('"The Moonwell Observatory"');
        await title.scrollIntoViewIfNeeded();
        await capture(brasswickPage.locator(inspectorFrame), 'devtools-reveal-fields');
        await inspector.getByRole('tab', { name: /^Commands/ }).click();
        const commands = inspector.getByRole('tabpanel', { name: /^Commands/ });
        await browserExpect(commands).toContainText('QuestmancerReflectRoomTitle');
        await browserExpect(commands).toContainText('The Moonwell Observatory');
        await capture(brasswickPage.locator(inspectorFrame), 'devtools-reveal');
        // Picking an instance persists the open panel across navigation, covering Resume session.
        await inspector.getByRole('button', { name: 'Close the inspector', exact: true }).click();
      } else {
        await browserExpect(brasswickPage.locator(inspectorFrame)).toHaveCount(0);
      }
      await browserExpect.poll(() => missedMiraReveal).toBe(true);
      await browserExpect(
        miraPage.getByRole('heading', { name: 'The Aurora Gate', exact: true }),
      ).toBeVisible();
      await miraPage.evaluate(() => window.dispatchEvent(new FocusEvent('focus')));
      await browserExpect(
        miraPage.getByRole('heading', { name: 'The Moonwell Observatory', exact: true }),
      ).toBeVisible();
      expect(await miraPage.evaluate(() => performance.timeOrigin)).toBe(miraDocument);
      await browserExpect(
        wicketPage.getByRole('heading', { name: 'The Aurora Gate' }),
      ).toBeVisible();
      const wicketDocument = await wicketPage.evaluate(() => performance.timeOrigin);
      wicketDisconnected = false;
      await browserExpect.poll(() => wicketConnections).toBe(2);
      await browserExpect(
        wicketPage.getByRole('heading', { name: 'The Moonwell Observatory', exact: true }),
      ).toBeVisible();
      expect(await wicketPage.evaluate(() => performance.timeOrigin)).toBe(wicketDocument);
      await browserExpect(wicketPage.getByText('Reconnecting to the room…')).toHaveCount(0);
      if (inspectorEnabled) {
        const reconnectInspector = wicketPage.frameLocator(inspectorFrame);
        await reconnectInspector
          .getByRole('button', { name: 'Pick an element on the page' })
          .click();
        await wicketPage.getByRole('heading', { name: 'The Moonwell Observatory' }).click();
        await reconnectInspector
          .getByRole('button', { name: /ObservedRoom/ })
          .first()
          .click();
        await reconnectInspector.getByRole('tab', { name: /^Model/ }).click();
        const model = reconnectInspector.getByRole('tabpanel', { name: /^Model/ });
        await model.getByRole('button', { name: /^connection(?:,|$)/ }).click();
        const tag = model.locator('[data-change="changed"]').filter({ hasText: /^_tag/ });
        await browserExpect(tag.locator('del')).toHaveText('"Reconnecting"');
        await browserExpect(tag.locator('ins')).toHaveText('"Live"');
        await capture(wicketPage.locator(inspectorFrame), 'devtools-reconnect-fields');
        await reconnectInspector
          .getByRole('button', { name: 'Close the inspector', exact: true })
          .click();
      }

      const generated = await read(api + 'assets/' + job.assetId, wicket.cookie);
      expect(generated.status).toBe(200);
      expect(generated.headers.get('content-type')).toBe('image/png');
      await dm.getByLabel('Describe the sprite').fill('Pip with a lantern');
      await dm.getByRole('button', { name: 'Prepare sample sprite', exact: true }).click();
      await browserExpect(dm.getByRole('img', { name: 'Draft sprite of Pip' })).toBeVisible({
        timeout: 25_000,
      });
      await dm.waitForFunction(() => {
        const image = document.querySelector<HTMLImageElement>('img[alt="Draft sprite of Pip"]');
        return image?.complete && image.naturalWidth > 0;
      });
      await capture(
        dm.getByRole('img', { name: 'Draft sprite of Pip' }).locator('..'),
        'dm-sprite-preview',
      );
      await dm.getByRole('button', { name: 'Apply to Pip', exact: true }).click();
      await browserExpect
        .poll(async () => {
          // SAFETY: The authenticated room endpoint returns a RoomView.
          const state = (await (await read(api + 'room', wicket.cookie)).json()) as RoomView;
          return state.tokens.find((token) => token.id === 'pip')?.artVersion;
        })
        .toBe(1);
      await Promise.all(
        pages.map(async (page, index) => {
          await page.waitForFunction(() => {
            const backdrop = document.querySelector<HTMLImageElement>('.scene-board .scene-art');
            const pip = document.querySelector<HTMLImageElement>(
              'button[aria-label="Select Pip"] img',
            );
            return (
              backdrop?.complete &&
              backdrop.naturalWidth === 1024 &&
              pip?.complete &&
              pip.naturalWidth > 0 &&
              new URL(pip.src).pathname.includes('/api/assets/')
            );
          });
          await capture(page.getByRole('main'), 'room-' + labels[index]!.toLowerCase());
        }),
      );
      const beforePrivateEdit = playerFrames.length;
      await dm.getByRole('button', { name: 'Save room to Ledger', exact: true }).click();
      await dm.getByLabel('Session notes · DM only').fill('The south stair is secret.');
      await dm.getByRole('button', { name: 'Save entry', exact: true }).click();
      await browserExpect(
        dm.getByRole('button', { name: 'Prepare party entry', exact: true }),
      ).toBeEnabled();
      await dm.reload();
      await browserExpect(dm.getByLabel('Session notes · DM only')).toHaveValue(
        'The south stair is secret.',
      );
      await dm.getByRole('button', { name: 'Prepare party entry', exact: true }).click();
      await browserExpect(dm.getByLabel('Party title')).toBeFocused();
      await dm.getByLabel('Party title').fill('Moonwell recap');
      await dm.getByLabel('Party recap').fill('Three adventurers looked through the telescope.');
      await dm.getByRole('button', { name: 'Preview party entry', exact: true }).click();
      await browserExpect(
        dm.getByRole('heading', { name: 'Party preview', exact: true }),
      ).toBeFocused();
      await dm.waitForFunction(() => {
        const image = document.querySelector<HTMLImageElement>('.party-editor .party-entry img');
        return image?.complete && image.naturalWidth === 1024;
      });
      await capture(dm.getByRole('region', { name: 'Party preview' }), 'dm-party-preview');
      for (const actor of actors) {
        expect(await (await read(api + 'party-ledger', actor.cookie)).json()).toEqual([]);
      }
      expect(playerFrames).toHaveLength(beforePrivateEdit);
      await dm.getByRole('button', { name: 'Publish to party', exact: true }).click();
      await Promise.all(
        pages.map(async (page, index) => {
          await browserExpect(
            page.getByRole('heading', { name: 'Moonwell recap', exact: true }),
          ).toBeVisible();
          await page.goto(origin + '/app');
          await page.getByRole('link', { name: 'Resume session', exact: true }).click();
          await browserExpect(
            page.getByRole('heading', { name: 'Moonwell recap', exact: true }),
          ).toBeVisible();
          await page.waitForFunction(() => {
            const image = document.querySelector<HTMLImageElement>(
              '#librarians-ledger .party-entry img',
            );
            return image?.complete && image.naturalWidth === 1024;
          });
          await browserExpect(page.getByText('The south stair is secret.')).toHaveCount(0);
          await browserExpect(
            page.getByRole('heading', { name: 'Next room', exact: true }),
          ).toHaveCount(0);
          await capture(
            page.getByRole('region', { name: 'Party Ledger' }),
            'party-ledger-' + labels[index]!.toLowerCase(),
          );
        }),
      );
      for (const actor of actors) {
        expect((await read(api + 'ledger', actor.cookie)).status).toBe(404);
        expect(await (await read(api + 'party-ledger', actor.cookie)).text()).not.toContain(
          'south stair',
        );
      }
      expect(playerFrames).toContain('party-ledger');
      expect(playerFrames.every((frame) => frame === 'room' || frame === 'party-ledger')).toBe(
        true,
      );
      await dm.goto(origin + team);
      await dm.getByRole('link', { name: 'Team settings' }).click();
      await dm.getByRole('button', { name: 'Remove member ' + mira.email, exact: true }).click();
      await dm.getByRole('dialog').getByRole('button', { name: 'Confirm removal' }).click();
      await browserExpect(
        dm.getByRole('button', { name: 'Remove member ' + mira.email, exact: true }),
      ).toHaveCount(0);
      expect((await read(api + 'room', mira.cookie)).status).toBe(404);
      expect((await read(api + 'party-ledger', mira.cookie)).status).toBe(404);
      expect((await upgrade(mira.cookie)).status).toBe(404);
      await wicketPage
        .getByRole('button', { name: 'Select Wicket', exact: true })
        .press('ArrowRight');
      await browserExpect(
        pages[0]!.getByText('Room access ended.', { exact: false }),
      ).toBeVisible();
      await browserExpect(pages[0]!.getByRole('heading', { name: 'Moonwell recap' })).toHaveCount(
        0,
      );
    } finally {
      await browser.close();
    }
  } catch (error) {
    if (!stopped) throw error;
  } finally {
    if (launchedByInspector) process.off('message', receive);
    await stopLocalStack(child);
  }
}

test(
  'Questmancer opens one private table for a DM and three distinct player seats',
  runQuestmancer,
  fixtureTimeout,
);
