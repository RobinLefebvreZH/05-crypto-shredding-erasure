// The pilot's workflow, independent of the web layer: onboard, view, check, erase.
// Synthetic data only. Nothing here logs record contents.

import { commit, verifyCommitment, registryName } from '../commitment.js';
import { retentionEnd } from '../retention.js';
import { handleErasureRequest } from '../erasure.js';

const FIELDS = ['name', 'domicile', 'documentNumber'];
const DATE = /^\d{4}-\d{2}-\d{2}$/;

function parseDate(value, label) {
  if (typeof value !== 'string' || !DATE.test(value)) throw new Error(`${label} must be a date (YYYY-MM-DD)`);
  const d = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) throw new Error(`${label} is not a valid date`);
  return d;
}

function cleanRecord(input) {
  const record = {};
  for (const f of FIELDS) {
    const v = input?.[f];
    if (typeof v !== 'string' || v.trim() === '' || v.length > 200) throw new Error(`${f} is required (max. 200 characters)`);
    record[f] = v.trim();
  }
  return record;
}

export class PilotService {
  #keys; #records; #chain;

  constructor({ keys, records, chain }) {
    this.#keys = keys;
    this.#records = records;
    this.#chain = chain;
  }

  async onboard({ subjectId, record, relationshipActive, relationshipEnd, lastFinancialYearEnd }) {
    if (typeof subjectId !== 'string' || !/^[A-Za-z0-9-]{3,64}$/.test(subjectId)) {
      throw new Error('Pseudonymous id: 3 to 64 letters, digits or hyphens');
    }
    const clean = cleanRecord(record);
    const relEnd = parseDate(relationshipEnd, 'End of relationship');
    const fyEnd = parseDate(lastFinancialYearEnd, 'End of last financial year');

    await this.#keys.create(subjectId);
    let ref;
    try {
      const envelope = await this.#keys.encrypt(subjectId, JSON.stringify(clean), subjectId);
      const salt = await this.#keys.salt(subjectId);
      const commitment = commit(clean, salt);
      const name = registryName(salt);
      salt.fill(0);
      ref = this.#records.put({
        subjectId,
        envelope,
        commitment,
        registryName: name,
        relationshipActive: Boolean(relationshipActive),
        relationshipEnd,
        lastFinancialYearEnd,
        retentionEndsAt: retentionEnd({ relationshipEnd: relEnd, lastFinancialYearEnd: fyEnd }).toISOString(),
        createdAt: new Date().toISOString(),
        setTx: null,
      });
    } catch (err) {
      await this.#keys.shred(subjectId).catch(() => {});
      throw err;
    }
    return this.writeOnChain(ref);
  }

  // Also used to retry when the transaction failed during onboarding.
  async writeOnChain(ref) {
    const entry = this.#records.get(ref);
    if (entry.setTx) return this.summary(entry);
    const tx = await this.#chain.setCommitment(entry.registryName, entry.commitment);
    this.#records.update(ref, { setTx: tx });
    return this.summary({ ...entry, setTx: tx });
  }

  summary(e) {
    return {
      ref: e.ref,
      subjectId: e.subjectId,
      relationshipActive: e.relationshipActive,
      retentionEndsAt: e.retentionEndsAt,
      registryName: e.registryName,
      commitment: e.commitment,
      setTx: e.setTx,
      createdAt: e.createdAt,
    };
  }

  list() {
    return this.#records.list().map((e) => this.summary(e)).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  }

  async view(ref) {
    const e = this.#records.get(ref);
    return JSON.parse(await this.#keys.decrypt(e.subjectId, e.envelope, e.subjectId));
  }

  // Compares the on-chain value with a fresh commitment computed from the decrypted record.
  async check(ref) {
    const e = this.#records.get(ref);
    const onChain = await this.#chain.getCommitment(e.registryName);
    if (!onChain) return { onChain: false, matches: false };
    const record = JSON.parse(await this.#keys.decrypt(e.subjectId, e.envelope, e.subjectId));
    const salt = await this.#keys.salt(e.subjectId);
    const matches = verifyCommitment(record, salt, onChain);
    salt.fill(0);
    return { onChain: true, matches };
  }

  // Erasure request: refused while a retention duty runs. Otherwise the on-chain entry is
  // removed first, then key and salt are destroyed, then the encrypted file is deleted.
  async erase(ref, now = new Date()) {
    const e = this.#records.get(ref);
    const chain = this.#chain;
    const keys = this.#keys;
    const store = {
      async shred(subjectId, when) {
        const removeTx = e.setTx ? await chain.removeCommitment(e.registryName) : null;
        return { ...(await keys.shred(subjectId, when)), removeTx };
      },
    };
    const result = await handleErasureRequest({
      subjectId: e.subjectId,
      retentionEndsAt: new Date(e.retentionEndsAt),
      relationshipActive: e.relationshipActive,
      store,
      now,
    });
    if (result.status === 'shredded') {
      this.#records.delete(ref);
      this.#records.appendReceipt(result.receipt);
    }
    return result;
  }

  receipts() {
    return this.#records.receipts();
  }
}
