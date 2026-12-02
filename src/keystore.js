// Key store interface and the in-memory implementation used by the tests.
//
// Every backend exposes the same five operations, so the rest of the code never sees raw key material:
//   create(subjectId)                      generate a data key and a salt for one subject
//   encrypt(subjectId, plaintext, context) AES-256-GCM, returns the envelope of src/envelope.js
//   decrypt(subjectId, envelope, context)
//   salt(subjectId)                        the commitment salt (needed to verify an on-chain commitment)
//   shred(subjectId, now)                  destroy key and salt, return a receipt free of personal data
//
// In production the keys live in SoftHSM, a hardware security module or a cloud key service
// (src/keystore-pkcs11.js). Shredding there means destroying every copy, backups and escrow included
// (NIST SP 800-88 Rev. 2, cryptographic erase). This in-memory class exists only to make the logic testable.

import { createHash } from 'node:crypto';
import { generateDataKey, encryptRecord, decryptRecord } from './envelope.js';
import { newSalt } from './commitment.js';

// Pseudonymous reference used in receipts and key labels. It never contains the subject id itself.
export function subjectRef(subjectId) {
  if (typeof subjectId !== 'string' || subjectId.length === 0) throw new TypeError('A non-empty subject id is required');
  return createHash('sha256').update(subjectId, 'utf8').digest('hex');
}

export function shredReceipt(subjectId, now, method) {
  return { subjectRef: subjectRef(subjectId), shreddedAt: now.toISOString(), method };
}

export class MemoryKeyStore {
  #entries = new Map();

  async create(subjectId) {
    if (this.#entries.has(subjectId)) throw new Error('Subject already has key material');
    this.#entries.set(subjectId, { key: generateDataKey(), salt: newSalt() });
  }

  #get(subjectId) {
    const entry = this.#entries.get(subjectId);
    if (!entry) throw new Error('No key material for this subject (unknown or shredded)');
    return entry;
  }

  async encrypt(subjectId, plaintext, context) {
    return encryptRecord(this.#get(subjectId).key, plaintext, context);
  }

  async decrypt(subjectId, envelope, context) {
    return decryptRecord(this.#get(subjectId).key, envelope, context);
  }

  async salt(subjectId) {
    return Buffer.from(this.#get(subjectId).salt);
  }

  // Overwrites the buffers (best effort in a garbage-collected runtime) and forgets them.
  async shred(subjectId, now = new Date()) {
    const entry = this.#get(subjectId);
    entry.key.fill(0);
    entry.salt.fill(0);
    this.#entries.delete(subjectId);
    return shredReceipt(subjectId, now, 'key-and-salt-destruction');
  }

  async close() {}
}
