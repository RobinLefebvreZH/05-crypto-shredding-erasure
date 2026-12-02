// Per-subject envelope encryption with AES-256-GCM.
// Uses only the Node.js built-in crypto module (OpenSSL), so no third-party code is involved.
// Reference for the mode: NIST SP 800-38D, https://csrc.nist.gov/pubs/sp/800/38/d/final

import { randomBytes, createCipheriv, createDecipheriv } from 'node:crypto';

const ALGORITHM = 'aes-256-gcm';
const KEY_BYTES = 32;
const IV_BYTES = 12;
const TAG_BYTES = 16;

export function generateDataKey() {
  return randomBytes(KEY_BYTES);
}

function assertKey(key) {
  if (!Buffer.isBuffer(key) || key.length !== KEY_BYTES) throw new TypeError('Data key must be a 32-byte Buffer');
}

// `context` is bound as additional authenticated data (for example the pseudonymous
// subject id), so a ciphertext cannot be silently moved to another record.
export function encryptRecord(key, plaintext, context) {
  assertKey(key);
  if (typeof context !== 'string' || context.length === 0) throw new TypeError('A non-empty context is required');
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv(ALGORITHM, key, iv, { authTagLength: TAG_BYTES });
  cipher.setAAD(Buffer.from(context, 'utf8'));
  const ciphertext = Buffer.concat([cipher.update(Buffer.from(plaintext, 'utf8')), cipher.final()]);
  return {
    v: 1,
    alg: 'A256GCM',
    iv: iv.toString('base64'),
    tag: cipher.getAuthTag().toString('base64'),
    ct: ciphertext.toString('base64'),
  };
}

export function decryptRecord(key, envelope, context) {
  assertKey(key);
  if (envelope?.v !== 1 || envelope?.alg !== 'A256GCM') throw new Error('Unsupported envelope');
  const decipher = createDecipheriv(ALGORITHM, key, Buffer.from(envelope.iv, 'base64'), { authTagLength: TAG_BYTES });
  decipher.setAAD(Buffer.from(context, 'utf8'));
  decipher.setAuthTag(Buffer.from(envelope.tag, 'base64'));
  return Buffer.concat([decipher.update(Buffer.from(envelope.ct, 'base64')), decipher.final()]).toString('utf8');
}
