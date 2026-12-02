import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readConfig, openKeyStore } from '../src/keystore-factory.js';

test('defaults to the memory backend for tests', async () => {
  assert.equal((await openKeyStore(readConfig({}))).constructor.name, 'MemoryKeyStore');
});

test('pkcs11 requires module, token and a PIN file, never a PIN value', () => {
  assert.throws(() => readConfig({ KEYSTORE_BACKEND: 'pkcs11' }), /PKCS11_MODULE_PATH/);
  const cfg = readConfig({ KEYSTORE_BACKEND: 'pkcs11', PKCS11_MODULE_PATH: '/usr/lib/softhsm/libsofthsm2.so', PKCS11_TOKEN_LABEL: 'pilot', PKCS11_PIN_FILE: '/run/secrets/pin' });
  assert.equal(cfg.backend, 'pkcs11');
});

test('the cloud backend fails loudly instead of falling back to memory', async () => {
  await assert.rejects(openKeyStore({ backend: 'cloud', provider: 'x', keyId: 'y' }), /not implemented/);
  assert.throws(() => readConfig({ KEYSTORE_BACKEND: 'disk' }));
});

test('a PIN file readable by group or others is refused', async () => {
  const { mkdtempSync, writeFileSync, chmodSync } = await import('node:fs');
  const { join } = await import('node:path');
  const { tmpdir } = await import('node:os');
  const { readPin } = await import('../src/keystore-pkcs11.js');
  const file = join(mkdtempSync(join(tmpdir(), 'pin-')), 'user.pin');
  writeFileSync(file, '0000\n');
  chmodSync(file, 0o644);
  assert.throws(() => readPin(file), /chmod 600/);
  chmodSync(file, 0o600);
  assert.equal(readPin(file), '0000');
});
