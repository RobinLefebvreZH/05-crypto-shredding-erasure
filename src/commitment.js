// Salted commitments: the only investor-related value that may be written on-chain.
// commitment = SHA-256(domain || salt || canonical(record)), with a 32-byte random salt kept off-chain.
// Destroying the salt removes the link between the commitment and the record (see docs/ARCHITECTURE.md).
// The EDPB warns that hashing alone is not anonymisation: the secret salt is what prevents enumeration.

import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { canonicalize } from './canonical.js';

const DOMAIN = Buffer.from('crypto-shredding-erasure/commitment/v1\0', 'utf8');
const SALT_BYTES = 32;

export function newSalt() {
  return randomBytes(SALT_BYTES);
}

export function commit(record, salt) {
  if (!Buffer.isBuffer(salt) || salt.length !== SALT_BYTES) throw new TypeError('Salt must be a 32-byte Buffer');
  return createHash('sha256').update(DOMAIN).update(salt).update(canonicalize(record), 'utf8').digest('hex');
}

// Name under which the commitment is stored on-chain (CommitmentDocumentEngine). It is derived from
// the salt, not from the subject id, so it becomes unlinkable together with the commitment once the
// salt is destroyed. 64 lowercase hex characters.
const NAME_DOMAIN = Buffer.from('crypto-shredding-erasure/registry-name/v1\0', 'utf8');

export function registryName(salt) {
  if (!Buffer.isBuffer(salt) || salt.length !== SALT_BYTES) throw new TypeError('Salt must be a 32-byte Buffer');
  return createHash('sha256').update(NAME_DOMAIN).update(salt).digest('hex');
}

export function verifyCommitment(record, salt, commitmentHex) {
  const expected = Buffer.from(commit(record, salt), 'hex');
  const given = Buffer.from(commitmentHex, 'hex');
  return given.length === expected.length && timingSafeEqual(given, expected);
}
