// The same behaviour is required from every key store backend.
// The memory backend always runs. The pkcs11 backend runs when KEYSTORE_BACKEND=pkcs11 is set
// (see "SoftHSM" in README.md); otherwise it is reported as skipped.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readConfig, openKeyStore, commit, verifyCommitment } from '../src/index.js';

// Synthetic data only. Never use real personal data in tests.
const record = { name: 'Test Person', domicile: 'CH', documentNumber: 'X0000000' };

const backends = [{ name: 'memory', config: { backend: 'memory' } }];
if (process.env.KEYSTORE_BACKEND === 'pkcs11') backends.push({ name: 'pkcs11', config: readConfig(process.env) });
else test('pkcs11 backend', { skip: 'KEYSTORE_BACKEND=pkcs11 not set' }, () => {});

for (const { name, config } of backends) {
  test(`${name}: full life cycle from onboarding to shredding`, async () => {
    const store = await openKeyStore(config);
    const subject = `test-${randomUUID()}`;
    try {
      await store.create(subject);
      await assert.rejects(store.create(subject), /already/);

      const env = await store.encrypt(subject, JSON.stringify(record), subject);
      assert.deepEqual(Object.keys(env), ['v', 'alg', 'iv', 'tag', 'ct']);
      assert.deepEqual(JSON.parse(await store.decrypt(subject, env, subject)), record);
      await assert.rejects(store.decrypt(subject, env, 'another-context'));

      const salt = await store.salt(subject);
      assert.equal(salt.length, 32);
      assert.equal(verifyCommitment(record, salt, commit(record, salt)), true);

      const receipt = await store.shred(subject, new Date('2037-01-01T00:00:00Z'));
      assert.equal(receipt.subjectRef.length, 64);
      assert.ok(!JSON.stringify(receipt).includes(subject));
      await assert.rejects(store.decrypt(subject, env, subject));
      await assert.rejects(store.salt(subject));
      await assert.rejects(store.shred(subject));
    } finally {
      await store.close();
    }
  });
}
