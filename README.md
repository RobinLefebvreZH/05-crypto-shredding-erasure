# Crypto-Shredding Erasure

Crypto-shredding and salted commitments for FADP and GDPR aligned erasure of investor data.

> **Status:** research prototype. Not audited. Synthetic data and test networks only. Nothing in this repository is legal, tax or investment advice.

## Why this exists

Ledgers are built so that nothing can be removed, while the FADP requires that personal data be destroyed or anonymised once no longer needed. This project keeps personal data off the ledger, writes only salted commitments on-chain, and encrypts each investor record under its own key. When the retention period ends, destroying the key and the salt leaves nothing on the ledger that anyone can link to a person.

The design follows the working paper *Erasure by Key Destruction* by Robin Gregory Lefebvre (November 2026), included in [docs/paper/](docs/paper/) as PDF and Word files.

## Goal

A working proof of concept on Ethereum Sepolia, then a limited mainnet proof of concept once the audit and legal gates are passed. See [docs/PILOT.md](docs/PILOT.md).

## What is in this repository

- `src/envelope.js`: per-subject AES-256-GCM encryption, with the subject id bound as authenticated data.
- `src/commitment.js`: salted SHA-256 commitments with domain separation.
- `src/retention.js`: earliest shredding date under Art. 7 para. 3 AMLA and Art. 958f CO.
- `src/keystore.js`: the key store interface (create, encrypt, decrypt, salt, shred) and the in-memory store used by tests.
- `src/keystore-pkcs11.js`: the same interface on SoftHSM or a hardware security module through PKCS#11. Keys are generated inside the token, non-extractable, and never reach the application.
- `src/keystore-factory.js`: one switch (`KEYSTORE_BACKEND`) between `memory`, `pkcs11` and `cloud`. The cloud backend is not implemented yet and fails loudly rather than fall back to memory.
- `src/erasure.js`: the decision logic for an erasure request, with a receipt free of personal data.
- `scripts/softhsm-init.sh`: creates a SoftHSM token outside the repository, with random PINs that are never printed.
- `src/app/`: the local interface (`npm run ui`), a page on `http://127.0.0.1` to onboard test investors, check their commitment on Sepolia and request erasure. Node's built-in web server, no dependency.
- `src/record-store.js` and `src/chain.js`: encrypted records on disk (owner-only files) and the calls to the registry through Foundry's `cast`.
- `contracts/CommitmentDocumentEngine.sol`: the on-chain commitment registry, read by an unmodified CMTAT v3.0.0 token. One salted commitment per investor, under a name derived from the salt; no URI, no personal data.
- `contracts/script/Deploy.s.sol`: deploys the registry and the token on Sepolia (and refuses any other network).

## What is deliberately not here (yet)

- A production key store. SoftHSM is for the pilot only; production needs a hardware security module or a cloud key service (see [OPEN_QUESTIONS.md](docs/OPEN_QUESTIONS.md)).
- Backup rotation and copies held by third parties, which the operator must handle.
- Tax and contractual retention periods beyond ten years.

## Sepolia deployment

| Contract | Address |
|---|---|
| CommitmentDocumentEngine | [0x9a62E97b82d78fE1ddEC98544a176a8802F85d37](https://sepolia.etherscan.io/address/0x9a62E97b82d78fE1ddEC98544a176a8802F85d37) |
| CMTATStandalone v3.0.0 | [0x778d280BeA95723BceD48525801BE945EF75252A](https://sepolia.etherscan.io/address/0x778d280BeA95723BceD48525801BE945EF75252A) |

Deployed on 2 December 2026 from commit `eacdfdb`. Transactions, blocks and gas are recorded in [deployments/sepolia.json](deployments/sepolia.json). Test network only; no personal data is written to these contracts.

## Design decisions

**Commitment registry: audited CMTAT v3.0.0 token, with our own minimal document engine.** CMTAT v3.0.0 is the last formally audited CMTAT release (Halborn, 2025); CMTA states that v3.1.0 to v3.3.0 were only checked with automated tools. In v3.0.0 the token reads documents from a separate engine contract, and CMTA's own [DocumentEngine](https://github.com/CMTA/DocumentEngine) is marked by CMTA as not audited. Rather than add about 650 unaudited lines, this repository supplies a much smaller engine of its own, built on OpenZeppelin's audited access control, that stores salted commitments and nothing else. It implements the same CMTA interface, so CMTA's engine can replace it later without touching the token.

## Known limitations

These cannot be solved in the pilot. They are stated here so that nobody mistakes the pilot for proof of erasure.

- **SoftHSM deletes key files, it does not wipe them.** Each key object is stored in a file encrypted under the token's own key, and that token key survives shredding. Anyone holding a copy of the token folder and the user PIN could restore a shredded key from a backup or from disk remnants. A hardware security module wipes its key storage, which is why Phase 3 requires one. Never back up `~/.config/crypto-shredding-erasure`, and keep it out of cloud-synced folders. On macOS, `softhsm:init` excludes it from Time Machine.
- **Salts are readable by whoever holds the PIN.** A verifier needs the salt to check an on-chain commitment, so the salt cannot be locked inside the token the way the keys are. Until a subject is shredded, the PIN file therefore deserves the same protection as the records themselves: owner-only permissions, never in the repository, never in a backup.

- **The ledger keeps its history.** Removing a commitment after shredding clears it from the contract's current state, but the transaction that wrote it, and its event, stay readable forever. This is acceptable only because both on-chain values, the name and the commitment, are derived from the salt and from nothing else: once the salt is destroyed, neither can be linked to a person. The flip side is that a salt leaked at any point before shredding would allow that link permanently, which is one more reason to guard the PIN file. A design that writes no per-investor value on-chain at all is described in [docs/OPEN_QUESTIONS.md](docs/OPEN_QUESTIONS.md).

- **The local interface keeps the registrar's keystore password in a temporary file while it runs.** The file is readable by your user only, sits in a private temporary folder, and is deleted when the interface stops; it is never passed as a command argument, which other users could see. Anything running under your own user account could still read it during that time. The interface listens on 127.0.0.1 only and refuses requests from other websites (session token, host check, strict content security policy).

Details and the remaining open points: [docs/OPEN_QUESTIONS.md](docs/OPEN_QUESTIONS.md).

## Layout

```
src/                  envelope, commitments, retention, key stores, shredding (own code, Apache-2.0)
scripts/              SoftHSM token setup
contracts/            commitment registry, its tests and Sepolia deployment script (Solidity)
lib/                  audited dependencies as pinned git submodules (CMTAT v3.0.0, OpenZeppelin v5.4.0, forge-std)
test/                 tests with synthetic data
docs/                 architecture, legal basis, sources, open questions
```

## Quick start

Requires Node.js 22 or later. The default tests need no dependency.

```bash
git clone --recurse-submodules https://github.com/RobinLefebvreZH/05-crypto-shredding-erasure.git
cd 05-crypto-shredding-erasure
npm test
```

### Smart contracts

Requires [Foundry](https://getfoundry.sh). Clone with `--recurse-submodules`, or run `git submodule update --init` in an existing clone, then:

```bash
forge test
```

Deployment to Sepolia uses a key stored in Foundry's encrypted keystore (`cast wallet import`), never a key in `.env`:

```bash
forge script contracts/script/Deploy.s.sol --rpc-url sepolia --account <name> --broadcast --slow --skip-simulation
```

**Source verification on Etherscan.** The two Sepolia contracts are not verified yet, so Etherscan shows their bytecode but not their source. Anyone can publish the source and check that it matches this repository:

1. Create a free account and API key at [etherscan.io/myapikey](https://etherscan.io/myapikey) (plans: [etherscan.io/apis](https://etherscan.io/apis)). One key works for Sepolia.
2. Add it to `.env` as `ETHERSCAN_API_KEY=`. It is a secret: `.env` is never committed.
3. From this folder, run the deployment command with `--resume --verify` instead of `--broadcast --slow --skip-simulation`. Nothing is redeployed; only the source code is uploaded.

If you verify from another machine, the `broadcast/` folder of the original deployment is not available; use `forge verify-contract` with the addresses in [deployments/sepolia.json](deployments/sepolia.json) instead.

Use Foundry 1.10.1 or later. Sepolia runs the Glamsterdam rules since 6 October 2026, which raise the cost of deploying contracts; `--skip-simulation` lets the node estimate gas under those rules. `--slow` sends one transaction at a time, which accounts upgraded to smart accounts (EIP-7702) require.

### Local interface

The whole pilot runs from one page in your browser. It needs SoftHSM set up (below), the Sepolia deployment, Foundry, and these lines in `.env`: `SEPOLIA_RPC_URL`, `REGISTRAR_ADDRESS` and `REGISTRAR_ACCOUNT` (the name of the registrar's Foundry keystore).

```bash
npm run ui
```

The terminal asks once for the registrar's keystore password, checks that the keystore matches `REGISTRAR_ADDRESS`, then prints the address to open, `http://127.0.0.1:8787` by default. From the page you can:

1. onboard a test investor: the record is encrypted inside SoftHSM and its salted commitment is written on Sepolia (about 15 seconds);
2. view the decrypted record, or check that the on-chain commitment still matches it;
3. request erasure: refused while the ten-year retention runs; otherwise the on-chain entry is removed, key and salt are destroyed, the encrypted file is deleted and a receipt free of personal data is kept.

To try an erasure straight away, enter dates of business relationship and financial year that ended more than ten years ago. Stop the interface with Ctrl+C.

### SoftHSM

The `pkcs11` backend keeps every key inside a PKCS#11 token. SoftHSM v2 plays that role in the pilot; a hardware security module takes its place later, with the same code and another `PKCS11_MODULE_PATH`.

```bash
brew install softhsm
npm install
npm run softhsm:init
npm run test:pkcs11
```

On Debian or Ubuntu, replace the first line with `sudo apt install softhsm2`. `npm install` compiles [pkcs11js](https://github.com/PeculiarVentures/pkcs11js) 2.1.7, the only dependency, which needs the Xcode Command Line Tools on macOS. `softhsm:init` creates the token in `~/.config/crypto-shredding-erasure` with random PINs that are never printed, and writes a `.env` that holds paths only. Keep that folder out of backups and cloud-synced folders: a copy of it would defeat the shredding (see [Known limitations](#known-limitations)).

[graphene-pk11](https://github.com/PeculiarVentures/graphene), a higher-level library by the same maintainer, is an option for a later version.

## Configuration

Copy `.env.example` to `.env` if you need local settings. `.env` is ignored by git and must never contain a private key or any other secret value. See [SECURITY.md](SECURITY.md).

## Legal basis

Every provision below is reproduced **in full, in French and German**, with links to the official source, in [docs/LEGAL_BASIS.md](docs/LEGAL_BASIS.md).

| Provision | Why it matters here |
|---|---|
| Art. 5 lit. a FADP | Personal data means information on an identified or identifiable person; identifiability is relative to the holder. |
| Art. 6 para. 4 FADP | Destroy or anonymise data once no longer needed. |
| Art. 7 FADP | Privacy by design and by default. |
| Art. 32 para. 2 lit. c FADP | Deletion or destruction as a remedy. |
| Art. 7 para. 3 AMLA and Art. 958f CO | Ten-year retention that takes precedence over erasure while it runs. |
| Art. 17 and 25 GDPR | Right to erasure, with the legal-obligation exception, and data protection by design. |

## Documentation

- [Paper](docs/paper/): the working paper behind this project
- [Pilot plan](docs/PILOT.md): Sepolia, then mainnet, with gates
- [Architecture](docs/ARCHITECTURE.md): components, flows, trade-offs
- [Legal basis](docs/LEGAL_BASIS.md): full legal texts (FR/DE) with sources
- [Sources](docs/SOURCES.md): every reused component and reference, with links, versions and licences
- [Open questions](docs/OPEN_QUESTIONS.md): legal uncertainties and technical bottlenecks

## Licence and attribution

Code and documentation are licensed under the [Apache License 2.0](LICENSE). The working paper in `docs/paper/` is licensed under [CC BY-ND 4.0](docs/paper/LICENSE.md): it may be shared with attribution, but not altered. Keep the [NOTICE](NOTICE) file and credit the author in any copy or derivative work. [TERMS.md](TERMS.md) sets out the attribution rules, Swiss law and the jurisdiction of the courts of Zurich. Contact: robin.lefebvre.zh@gmail.com. Third-party components keep their own licences ([docs/SOURCES.md](docs/SOURCES.md)).

## Author

Robin Gregory Lefebvre, Zurich. [github.com/RobinLefebvreZH](https://github.com/RobinLefebvreZH)
