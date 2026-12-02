import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readConfig, createKeyStore } from '../src/keystore-factory.js';

test('defaults to the memory backend for tests', () => {
  assert.equal(createKeyStore(readConfig({})).constructor.name, 'MemoryKeyStore');
});

test('pkcs11 requires module, token and a PIN file, never a PIN value', () => {
  assert.throws(() => readConfig({ KEYSTORE_BACKEND: 'pkcs11' }), /PKCS11_MODULE_PATH/);
  const cfg = readConfig({ KEYSTORE_BACKEND: 'pkcs11', PKCS11_MODULE_PATH: '/usr/lib/softhsm/libsofthsm2.so', PKCS11_TOKEN_LABEL: 'pilot', PKCS11_PIN_FILE: '/run/secrets/pin' });
  assert.equal(cfg.backend, 'pkcs11');
});

test('unimplemented backends fail loudly instead of falling back to memory', () => {
  assert.throws(() => createKeyStore({ backend: 'cloud', provider: 'x', keyId: 'y' }), /not implemented/);
  assert.throws(() => readConfig({ KEYSTORE_BACKEND: 'disk' }));
});
