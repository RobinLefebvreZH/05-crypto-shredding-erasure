// Local interface: workflow and request protection. Memory key store, a fake chain, a
// temporary record directory and synthetic data only. No network access.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, statSync, writeFileSync, chmodSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { MemoryKeyStore } from '../src/keystore.js';
import { RecordStore } from '../src/record-store.js';
import { CastChain } from '../src/chain.js';
import { PilotService } from '../src/app/service.js';
import { createApp } from '../src/app/server.js';
import { request } from 'node:http';

class FakeChain {
  entries = new Map();
  n = 0;
  async setCommitment(name, c) { this.entries.set(name, c); return `0x${(++this.n).toString(16).padStart(64, '0')}`; }
  async removeCommitment(name) { this.entries.delete(name); return `0x${(++this.n).toString(16).padStart(64, '0')}`; }
  async getCommitment(name) { return this.entries.get(name) ?? null; }
}

const investor = (subjectId, relationshipEnd) => ({
  subjectId,
  record: { name: 'Test Person', domicile: 'CH', documentNumber: 'X0000000' },
  relationshipActive: false,
  relationshipEnd,
  lastFinancialYearEnd: relationshipEnd,
});

async function start() {
  const dir = mkdtempSync(join(tmpdir(), 'cse-test-'));
  const chain = new FakeChain();
  const service = new PilotService({ keys: new MemoryKeyStore(), records: new RecordStore(dir), chain });
  const app = createApp({ service });
  const port = await app.listen(0);
  const call = (path, body, headers = {}) => fetch(`http://127.0.0.1:${port}${path}`, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { 'X-Session-Token': app.token, 'Content-Type': 'application/json', ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { app, call, chain, dir };
}

test('full cycle: onboard, view, check, refuse during retention, erase after', async () => {
  const { app, call, chain, dir } = await start();
  try {
    let res = await call('/api/onboard', investor('test-old', '2014-01-31'));
    assert.equal(res.status, 200);
    const old = await res.json();
    assert.match(old.setTx, /^0x[0-9a-f]{64}$/);
    assert.equal(chain.entries.get(old.registryName), old.commitment);

    res = await call('/api/onboard', investor('test-new', '2030-06-30'));
    const fresh = await res.json();

    assert.deepEqual(await (await call(`/api/records/${old.ref}/view`, {})).json(), investor('x', 'y').record);
    assert.deepEqual(await (await call(`/api/records/${old.ref}/check`, {})).json(), { onChain: true, matches: true });

    const refused = await (await call(`/api/records/${fresh.ref}/erase`, {})).json();
    assert.equal(refused.status, 'retained');
    assert.ok(chain.entries.has(fresh.registryName));

    const done = await (await call(`/api/records/${old.ref}/erase`, {})).json();
    assert.equal(done.status, 'shredded');
    assert.ok(!chain.entries.has(old.registryName));
    assert.equal((await call(`/api/records/${old.ref}/view`, {})).status, 400);

    const receipts = await (await call('/api/receipts')).json();
    assert.equal(receipts.length, 1);
    assert.ok(!JSON.stringify(receipts).includes('test-old'));
    assert.match(receipts[0].removeTx, /^0x[0-9a-f]{64}$/);

    assert.equal(statSync(dir).mode & 0o777, 0o700);
    assert.equal(statSync(join(dir, `${fresh.ref}.json`)).mode & 0o777, 0o600);
  } finally {
    await app.close();
  }
});

test('requests without the session token, or for another host, are refused', async () => {
  const { app, call } = await start();
  try {
    assert.equal((await call('/api/records', undefined, { 'X-Session-Token': 'nope' })).status, 403);
    assert.equal((await call('/api/onboard', investor('test-a', '2014-01-31'), { 'X-Session-Token': '' })).status, 403);
    // fetch cannot override Host, so a raw request simulates a DNS-rebinding attempt.
    const port = Number(new URL((await call('/')).url).port);
    const status = await new Promise((resolve, reject) => {
      request({ host: '127.0.0.1', port, path: '/api/records', headers: { Host: 'evil.example', 'X-Session-Token': app.token } }, (r) => { r.resume(); resolve(r.statusCode); })
        .on('error', reject).end();
    });
    assert.equal(status, 421);
    const page = await call('/');
    assert.match(page.headers.get('content-security-policy'), /script-src 'self'/);
    assert.equal(page.headers.get('access-control-allow-origin'), null);
  } finally {
    await app.close();
  }
});

test('invalid input is rejected before any key is created', async () => {
  const { app, call } = await start();
  try {
    const bad = investor('test bad id', '2014-01-31');
    assert.equal((await call('/api/onboard', bad)).status, 400);
    const missing = { ...investor('test-b', '2014-01-31'), record: { name: '', domicile: 'CH', documentNumber: 'X' } };
    assert.equal((await call('/api/onboard', missing)).status, 400);
    assert.equal((await call('/api/records/not-a-ref/view', {})).status, 400);
  } finally {
    await app.close();
  }
});

test('cast errors never reveal the RPC URL', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'cse-cast-'));
  const fake = join(dir, 'cast');
  writeFileSync(fake, '#!/bin/sh\necho "Error: request to $6 failed" >&2\nexit 1\n');
  chmodSync(fake, 0o755);
  const secretUrl = 'https://eth-sepolia.g.alchemy.com/v2/SECRET-KEY';
  const chain = new CastChain({ engine: `0x${'1'.repeat(40)}`, rpcUrl: secretUrl, account: 'a', passwordFile: '/dev/null', cast: fake });
  await assert.rejects(chain.getCommitment('a'.repeat(64)), (err) => !err.message.includes('SECRET-KEY') && err.message.includes('[rpc]'));
});
