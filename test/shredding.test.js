import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  generateDataKey, encryptRecord, decryptRecord, newSalt, commit, verifyCommitment, registryName,
  retentionEnd, MemoryKeyStore, handleErasureRequest,
} from '../src/index.js';

// Synthetic data only. Never use real personal data in tests.
const record = { name: 'Test Person', domicile: 'CH', documentNumber: 'X0000000' };

test('encrypts and decrypts a record bound to its subject', () => {
  const key = generateDataKey();
  const env = encryptRecord(key, JSON.stringify(record), 'subject-001');
  assert.deepEqual(JSON.parse(decryptRecord(key, env, 'subject-001')), record);
  assert.throws(() => decryptRecord(key, env, 'subject-002'));
});

test('a ciphertext cannot be opened with another key', () => {
  const env = encryptRecord(generateDataKey(), 'secret', 'subject-001');
  assert.throws(() => decryptRecord(generateDataKey(), env, 'subject-001'));
});

test('commitment verifies only with the original salt', () => {
  const salt = newSalt();
  const c = commit(record, salt);
  assert.equal(verifyCommitment(record, salt, c), true);
  assert.equal(verifyCommitment(record, newSalt(), c), false);
  assert.equal(verifyCommitment({ ...record, domicile: 'FR' }, salt, c), false);
});

test('registry name is 64 hex characters, stable per salt and distinct from the commitment', () => {
  const salt = newSalt();
  const name = registryName(salt);
  assert.match(name, /^[0-9a-f]{64}$/);
  assert.equal(registryName(salt), name);
  assert.notEqual(registryName(newSalt()), name);
  assert.notEqual(commit(record, salt), name);
});

test('retention end takes the later of the AMLA and CO periods', () => {
  const end = retentionEnd({
    relationshipEnd: new Date('2026-03-31T00:00:00Z'),
    lastFinancialYearEnd: new Date('2026-12-31T00:00:00Z'),
  });
  assert.equal(end.toISOString(), '2036-12-31T00:00:00.000Z');
});

test('erasure is refused during retention and performed afterwards', async () => {
  const store = new MemoryKeyStore();
  await store.create('subject-001');
  const until = new Date('2036-12-31T00:00:00Z');

  const early = await handleErasureRequest({ subjectId: 'subject-001', retentionEndsAt: until, relationshipActive: false, store, now: new Date('2030-01-01T00:00:00Z') });
  assert.equal(early.status, 'retained');

  const late = await handleErasureRequest({ subjectId: 'subject-001', retentionEndsAt: until, relationshipActive: false, store, now: new Date('2037-01-01T00:00:00Z') });
  assert.equal(late.status, 'shredded');
  assert.equal(late.receipt.subjectRef.length, 64);
  await assert.rejects(store.salt('subject-001'));
});
