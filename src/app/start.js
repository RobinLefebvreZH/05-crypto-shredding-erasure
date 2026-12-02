// Starts the local interface:  npm run ui
//
// 1. Reads .env (paths, public addresses, RPC URL) and deployments/sepolia.json.
// 2. Asks once for the registrar's Foundry keystore password, without echoing it.
//    The password is written to an owner-only file in a private temporary directory, which
//    `cast` reads, and the directory is deleted when the interface stops.
// 3. Checks that the keystore really belongs to REGISTRAR_ADDRESS.
// 4. Opens the SoftHSM key store and serves the interface on http://127.0.0.1:<UI_PORT>.

import { readFileSync, mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readConfig, openKeyStore } from '../keystore-factory.js';
import { RecordStore, defaultStoreDir } from '../record-store.js';
import { CastChain } from '../chain.js';
import { PilotService } from './service.js';
import { createApp } from './server.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

function askHidden(question) {
  return new Promise((resolve, reject) => {
    const { stdin, stdout } = process;
    if (!stdin.isTTY) return reject(new Error('Run this in a terminal: the password is typed, never passed as an argument.'));
    stdin.setRawMode(true);
    stdout.write(question);
    stdin.resume();
    let value = '';
    const onData = (buf) => {
      for (const ch of buf.toString('utf8')) {
        if (ch === '\r' || ch === '\n') {
          stdin.setRawMode(false); stdin.pause(); stdin.off('data', onData); stdout.write('\n');
          return resolve(value);
        }
        if (ch === '\u0003') { stdout.write('\n'); process.exit(130); }
        if (ch === '\u007f') value = value.slice(0, -1);
        else value += ch;
      }
    };
    stdin.on('data', onData);
  });
}

function need(name) {
  const v = process.env[name];
  if (!v) throw new Error(`${name} is missing in .env (see .env.example)`);
  return v;
}

const keysConfig = readConfig();
if (keysConfig.backend !== 'pkcs11') throw new Error('The interface needs KEYSTORE_BACKEND=pkcs11 (run npm run softhsm:init first).');

const deployment = JSON.parse(readFileSync(join(ROOT, 'deployments', 'sepolia.json'), 'utf8'));
const engine = deployment.contracts.CommitmentDocumentEngine.address;
const rpcUrl = need('SEPOLIA_RPC_URL');
const account = need('REGISTRAR_ACCOUNT');
const expected = need('REGISTRAR_ADDRESS');

const secretDir = mkdtempSync(join(tmpdir(), 'cse-'));
const passwordFile = join(secretDir, 'p');
const cleanup = () => rmSync(secretDir, { recursive: true, force: true });
process.on('exit', cleanup);
for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(sig, () => process.exit(0));

writeFileSync(passwordFile, await askHidden(`Keystore password for ${account}: `), { mode: 0o600 });
const chain = new CastChain({ engine, rpcUrl, account, passwordFile });
const actual = await chain.registrarAddress().catch(() => { throw new Error('Wrong password, or the keystore does not exist (cast wallet list).'); });
if (actual.toLowerCase() !== expected.toLowerCase()) throw new Error(`Keystore ${account} is ${actual}, not REGISTRAR_ADDRESS ${expected}.`);

const keys = await openKeyStore(keysConfig);
process.on('exit', () => { keys.close().catch(() => {}); });
const storeDir = defaultStoreDir();
const records = new RecordStore(storeDir);
// A backup of the record store would keep encrypted copies; on macOS keep it out of Time Machine.
if (process.platform === 'darwin') { try { execFileSync('tmutil', ['addexclusion', storeDir], { stdio: 'ignore' }); } catch { /* not fatal */ } }
const app = createApp({ service: new PilotService({ keys, records, chain }) });
const port = await app.listen(Number(process.env.UI_PORT || 8787));

console.log(`\nCrypto-Shredding Pilot running on http://127.0.0.1:${port}`);
console.log(`Engine ${engine} on Sepolia, registrar ${actual}`);
console.log('Synthetic data only. Press Ctrl+C to stop.\n');
