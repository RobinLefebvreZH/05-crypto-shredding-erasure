// Selects the key store backend from configuration (see .env.example).
//
//   memory  : tests only, keys live in process memory.
//   pkcs11  : PKCS#11 interface. SoftHSM v2 by default in the pilot; the same code serves a
//             hardware security module by pointing PKCS11_MODULE_PATH to the vendor's library.
//   cloud   : a cloud key management service, as an option (provider and region to be chosen).
//
// pkcs11 and cloud are interfaces to be implemented in Phase 1 (docs/PILOT.md). They fail
// loudly instead of silently falling back to memory, so a misconfiguration can never put
// real key material in process memory.

import { MemoryKeyStore } from './keystore.js';

export const BACKENDS = Object.freeze(['memory', 'pkcs11', 'cloud']);

export function readConfig(env = process.env) {
  const backend = env.KEYSTORE_BACKEND ?? 'memory';
  if (!BACKENDS.includes(backend)) throw new Error(`KEYSTORE_BACKEND must be one of: ${BACKENDS.join(', ')}`);
  if (backend === 'pkcs11') {
    for (const k of ['PKCS11_MODULE_PATH', 'PKCS11_TOKEN_LABEL', 'PKCS11_PIN_FILE']) {
      if (!env[k]) throw new Error(`${k} is required for the pkcs11 backend`);
    }
    return { backend, modulePath: env.PKCS11_MODULE_PATH, tokenLabel: env.PKCS11_TOKEN_LABEL, pinFile: env.PKCS11_PIN_FILE };
  }
  if (backend === 'cloud') {
    for (const k of ['CLOUD_KMS_PROVIDER', 'CLOUD_KMS_KEY_ID']) {
      if (!env[k]) throw new Error(`${k} is required for the cloud backend`);
    }
    return { backend, provider: env.CLOUD_KMS_PROVIDER, keyId: env.CLOUD_KMS_KEY_ID };
  }
  return { backend };
}

export function createKeyStore(config) {
  switch (config.backend) {
    case 'memory':
      return new MemoryKeyStore();
    case 'pkcs11':
      throw new Error('pkcs11 backend not implemented yet (Phase 1). Use KEYSTORE_BACKEND=memory for tests.');
    case 'cloud':
      throw new Error('cloud backend not implemented yet (Phase 1). Use KEYSTORE_BACKEND=memory for tests.');
    default:
      throw new Error('Unknown backend');
  }
}
