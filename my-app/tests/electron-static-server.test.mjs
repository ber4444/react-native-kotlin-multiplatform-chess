import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';

import serverModule from '../electron/static-server.cjs';

const { createStaticServer, listenOnLoopback, resolveRequestPath } = serverModule;
const root = mkdtempSync(path.join(tmpdir(), 'chess-static-'));
writeFileSync(path.join(root, 'index.html'), '<title>Chess</title>');
writeFileSync(path.join(root, 'engine.wasm'), '');
const servers = [];

async function start(port = 0) {
  const server = createStaticServer(root);
  servers.push(server);
  return { server, port: await listenOnLoopback(server, port) };
}

after(() => {
  for (const server of servers) server.close();
  rmSync(root, { recursive: true });
});

test('paths outside the web root are refused', () => {
  assert.equal(resolveRequestPath('/srv/dist', '/../secret'), null);
  assert.equal(resolveRequestPath('/srv/dist', '/%2e%2e/dist-other/file'), null);
  assert.equal(resolveRequestPath('/srv/dist', '/%'), null);
  assert.equal(resolveRequestPath('/srv/dist', '/a.js?v=1'), path.join('/srv/dist', 'a.js'));
});

test('serves index.html at / and wasm with the type streaming compilation needs', async () => {
  const { port } = await start();
  const page = await fetch(`http://127.0.0.1:${port}/`);
  assert.equal(await page.text(), '<title>Chess</title>');
  const wasm = await fetch(`http://127.0.0.1:${port}/engine.wasm`);
  assert.equal(wasm.headers.get('content-type'), 'application/wasm');
  assert.equal((await fetch(`http://127.0.0.1:${port}/nope`)).status, 404);
});

test('listens on loopback only, and moves to a free port when the preferred one is taken', async () => {
  const first = await start();
  const second = await start(first.port);
  assert.equal(first.server.address().address, '127.0.0.1');
  assert.notEqual(second.port, first.port);
});
