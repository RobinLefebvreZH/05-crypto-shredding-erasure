// Minimal key store interface with an in-memory implementation for tests.
//
// In production the data keys and salts belong in a hardware security module or a
// threshold key management service, wrapped under a master key. Shredding there means
// destroying every copy, backups and escrow included (NIST SP 800-88 Rev. 2, cryptographic erase).
// This in-memory class exists only to make the logic testable.

import { createHash } from 'node:crypto';

export class MemoryKeyStore {
  #entries = new Map();

  put(subjectId, { key, salt }) {
    if (this.#entries.has(subjectId)) throw new Error('Subject already has key material');
    this.#entries.set(subjectId, { key: Buffer.from(key), salt: Buffer.from(salt) });
  }

  get(subjectId) {
    const entry = this.#entries.get(subjectId);
    if (!entry) throw new Error('No key material for this subject (unknown or shredded)');
    return entry;
  }

  // Overwrites the buffers (best effort in a garbage-collected runtime) and forgets them.
  // Returns a receipt that contains no personal data, only a hash of the pseudonymous id.
  shred(subjectId, now = new Date()) {
    const entry = this.#entries.get(subjectId);
    if (!entry) throw new Error('No key material for this subject (unknown or already shredded)');
    entry.key.fill(0);
    entry.salt.fill(0);
    this.#entries.delete(subjectId);
    return {
      subjectRef: createHash('sha256').update(subjectId, 'utf8').digest('hex'),
      shreddedAt: now.toISOString(),
      method: 'key-and-salt-destruction',
    };
  }
}
