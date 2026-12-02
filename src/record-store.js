// Off-chain store for encrypted investor records: one file per subject, owner-only permissions.
//
// A file holds the AES-256-GCM envelope (the record itself is never stored in clear), the
// pseudonymous subject id, the retention dates and the on-chain references. Files are named
// after the subject reference (a hash), never after the subject id.
// Shredding deletes the file. Copies made by backups are out of reach of this code: the
// store directory must be excluded from backups (README, "Known limitations").
// Erasure receipts are appended to receipts.jsonl; they contain no personal data.

import { mkdirSync, readFileSync, writeFileSync, readdirSync, unlinkSync, appendFileSync, existsSync, chmodSync } from 'node:fs';
import { join } from 'node:path';
import { homedir } from 'node:os';
import { subjectRef } from './keystore.js';

export function defaultStoreDir(env = process.env) {
  return env.RECORD_STORE_DIR || join(homedir(), '.local', 'share', 'crypto-shredding-erasure', 'records');
}

export class RecordStore {
  #dir;

  constructor(dir) {
    this.#dir = dir;
    mkdirSync(dir, { recursive: true, mode: 0o700 });
    chmodSync(dir, 0o700);
  }

  #file(ref) {
    if (!/^[0-9a-f]{64}$/.test(ref)) throw new Error('Invalid subject reference');
    return join(this.#dir, `${ref}.json`);
  }

  put(entry) {
    const ref = subjectRef(entry.subjectId);
    const file = this.#file(ref);
    if (existsSync(file)) throw new Error('A record already exists for this subject');
    writeFileSync(file, JSON.stringify({ ...entry, ref }), { mode: 0o600, flag: 'wx' });
    return ref;
  }

  update(ref, changes) {
    const entry = this.get(ref);
    writeFileSync(this.#file(ref), JSON.stringify({ ...entry, ...changes, ref }), { mode: 0o600 });
  }

  get(ref) {
    const file = this.#file(ref);
    if (!existsSync(file)) throw new Error('No record for this subject (unknown or shredded)');
    return JSON.parse(readFileSync(file, 'utf8'));
  }

  list() {
    return readdirSync(this.#dir)
      .filter((f) => /^[0-9a-f]{64}\.json$/.test(f))
      .map((f) => JSON.parse(readFileSync(join(this.#dir, f), 'utf8')));
  }

  delete(ref) {
    unlinkSync(this.#file(ref));
  }

  appendReceipt(receipt) {
    appendFileSync(join(this.#dir, 'receipts.jsonl'), `${JSON.stringify(receipt)}\n`, { mode: 0o600 });
  }

  receipts() {
    const file = join(this.#dir, 'receipts.jsonl');
    if (!existsSync(file)) return [];
    return readFileSync(file, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
  }
}
