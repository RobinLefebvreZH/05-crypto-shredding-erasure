// Writes and reads commitments on the CommitmentDocumentEngine through Foundry's `cast`.
//
// No signing code lives here: `cast` signs with the registrar's encrypted Foundry keystore.
// The keystore password is passed as a file path (owner-only file in a private temporary
// directory, created by the local interface and deleted when it stops), never as an argument,
// because process arguments are visible to other users of the machine.
// Commands run with execFile, without a shell, so no input is ever interpreted by a shell.

import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const exec = promisify(execFile);
const NAME = /^[0-9a-f]{64}$/;
const HASH = /^0x[0-9a-f]{64}$/;

// The most useful line of cast's error output: Foundry may print warnings (for example about
// .env) after the actual error, so lines starting with "Warning" are skipped. The RPC URL, which
// contains an API key, is removed.
export function castError(stderr, rpcUrl) {
  const lines = String(stderr || '').split('\n').map((l) => l.trim()).filter(Boolean);
  const pick = lines.find((l) => /^error/i.test(l)) ?? lines.filter((l) => !/^warning/i.test(l)).pop() ?? 'cast failed';
  return rpcUrl ? pick.split(rpcUrl).join('[rpc]') : pick;
}

// Minimum priority fee (tip) in wei on every transaction, so that none sits unmined when the base
// fee rises. The node still estimates the rest of the fee. Override with TX_PRIORITY_FEE_WEI.
export function priorityFee(env = process.env) {
  const v = env.TX_PRIORITY_FEE_WEI;
  return /^[0-9]+$/.test(v ?? '') ? v : '10000';
}

export class CastChain {
  #engine; #rpcUrl; #account; #passwordFile; #cast;

  // Errors from execFile repeat the full command line, which contains the RPC URL and its API key.
  // Only the last line of cast's own message is kept, with the URL removed.
  async #run(args, timeout) {
    try {
      return await exec(this.#cast, args, { timeout });
    } catch (err) {
      throw new Error(castError(err.stderr, this.#rpcUrl));
    }
  }

  constructor({ engine, rpcUrl, account, passwordFile, cast = 'cast' }) {
    if (!/^0x[0-9a-fA-F]{40}$/.test(engine)) throw new Error('Invalid engine address');
    if (!rpcUrl) throw new Error('SEPOLIA_RPC_URL is required');
    this.#engine = engine;
    this.#rpcUrl = rpcUrl;
    this.#account = account;
    this.#passwordFile = passwordFile;
    this.#cast = cast;
  }

  async #send(signature, args) {
    const { stdout } = await this.#run([
      'send', this.#engine, signature, ...args,
      '--rpc-url', this.#rpcUrl, '--account', this.#account, '--password-file', this.#passwordFile, '--priority-gas-price', priorityFee(), '--json',
    ], 180_000);
    const receipt = JSON.parse(stdout);
    if (receipt.status !== '0x1') throw new Error(`Transaction failed: ${receipt.transactionHash}`);
    return receipt.transactionHash;
  }

  async setCommitment(name, commitmentHex) {
    if (!NAME.test(name)) throw new Error('Invalid registry name');
    const c = `0x${commitmentHex}`;
    if (!HASH.test(c)) throw new Error('Invalid commitment');
    return this.#send('setCommitment(string,bytes32)', [name, c]);
  }

  async removeCommitment(name) {
    if (!NAME.test(name)) throw new Error('Invalid registry name');
    return this.#send('removeCommitment(string)', [name]);
  }

  // Returns the commitment stored on-chain under `name`, or null if there is none.
  async getCommitment(name) {
    if (!NAME.test(name)) throw new Error('Invalid registry name');
    const { stdout } = await this.#run([
      'call', this.#engine, 'getDocument(string)((string,bytes32,uint256))', name, '--rpc-url', this.#rpcUrl,
    ], 60_000);
    const hash = stdout.match(/0x[0-9a-f]{64}/)?.[0];
    return !hash || /^0x0{64}$/.test(hash) ? null : hash.slice(2);
  }

  async registrarAddress() {
    const { stdout } = await this.#run(['wallet', 'address', '--account', this.#account, '--password-file', this.#passwordFile], 60_000);
    return stdout.trim();
  }
}
