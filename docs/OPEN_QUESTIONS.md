# Open questions and bottlenecks

This list is meant to be read before each milestone. Items are removed only when answered with a source.

## Legal

- No Swiss decision or FDPIC guidance yet says that key destruction equals anonymisation under Art. 6 para. 4 FADP. Should we ask the FDPIC for an opinion?
- Which tax limitation periods apply to investor records in each canton concerned?
- How exactly should the erasure confirmation be worded so that it informs without overstating?

## Technical

- A single forgotten backup of a key undoes the deletion. Backup rotation must be documented and tested.
- The paper cites NIST SP 800-88 Rev. 1, which NIST withdrew on 26 September 2025 in favour of Rev. 2. The paper should be updated.
- Choice of HSM or cloud key service for production, and how to prove destruction of every copy.
- Cloud key services can impose a waiting period before a key is really destroyed, and replicate keys across regions. The receipt and the investor confirmation must reflect the provider's actual deletion semantics, and the region must suit Swiss data residency expectations.
- SoftHSM is software: it protects nothing against an attacker on the same machine. It is fine for the Sepolia pilot, not for real investor data.
- **SoftHSM deletes files, it does not zeroise them.** Destroying a key removes its object file, but the file was encrypted under the token's own key, which survives. Anyone holding a copy of the token directory and the user PIN could recover a shredded key from a backup or from disk remnants. Real HSMs zeroise key storage. For the pilot: never back up the token directory, keep it outside cloud-synced folders, and treat SoftHSM shredding as a demonstration, not as proof of erasure.
- **One commitment per investor on-chain.** Even unlinkable, each entry shows when an investor was onboarded and how many investors there are. An alternative for a later version: write only a Merkle root of all commitments per period, and give each investor an off-chain inclusion proof. No per-investor value would then reach the ledger. Cost: a more complex registrar and proofs to keep off-chain. To be decided with the Phase 2 legal opinion.
- **Deployment costs under Glamsterdam.** Sepolia applies EIP-8037 since 6 October 2026, which charges separately for creating state, deployed bytecode included. The engine used 7,396,858 gas and the CMTAT token 34,065,806, about seven times the 1,081,690 and 4,923,466 measured under the previous rules. Writing a commitment creates storage too and will cost more than before. Mainnet costs for Phase 3 must be recalculated once Glamsterdam is scheduled there. The Foundry tests still run under the Prague rules (`evm_version` in `foundry.toml`) and should move to the new rules once Foundry supports them as a target.
- **Listing names.** `getAllDocuments` is required by the CMTA interface and returns every name at once, which becomes too costly for a node to answer once the list is long. `documentCount` and `getDocumentNames(start, limit)` read the list in pages; off-chain tools should use them.
- **pkcs11js is a native addon.** It is compiled on install (Xcode Command Line Tools on macOS, build tools on Linux) and must be rebuilt when Node.js changes major version. It is an optional dependency, so the memory backend and the default tests work without it.
- **Salt objects are readable after login.** A verifier needs the salt to check an on-chain commitment, so the salt cannot be non-extractable. Whoever holds the PIN can read every salt until it is shredded. Access to the PIN file is therefore as sensitive as access to the records.

## Common to all six projects

- **Audit before any real use.** Own code is small on purpose so that a Swiss audit stays affordable, but it has not been audited.
- **Legislation moves.** The legal texts in `LEGAL_BASIS.md` are dated. Re-check them on Fedlex and EUR-Lex before relying on them.
- **No personal data in this repository, ever,** including in tests, issues and pull requests.
- **Terms under Swiss law.** A choice of law and forum binds a person only if it was agreed. Publishing terms next to an open-source licence may not bind every user, in particular consumers and users domiciled in the EU or EFTA, where international conventions can apply. To be confirmed in the legal opinion of Phase 2.
- **Authorities.** No contact yet. Usual routes: an advance tax ruling requested in writing from the ESTV; the FDPIC for data protection questions; for Lex Koller, the authority designated by the canton where the property lies; FINMA's FinTech desk for licensing questions. Ideally through the law firm that writes the Phase 2 opinion.
- **Mainnet and licensing.** Running a pilot with third-party participants or assets can make the operator a financial intermediary under the AMLA or require a FINMA licence. The pilot stays on own test assets until this is clarified.
- **Attribution.** Apache-2.0 allows commercial reuse. It protects authorship through the NOTICE file, the ban on using the author's name for endorsement, and Swiss moral rights (Art. 9 URG). A clause forbidding sale outright would make the project no longer open source.
