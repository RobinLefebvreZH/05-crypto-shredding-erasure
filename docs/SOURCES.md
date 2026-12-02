# Sources

Only primary or highly reputable sources are used: official legal portals, regulators, standard bodies, the maintainers of audited open-source code, and recognised law or audit firms. Legal texts are listed separately, in full, in [LEGAL_BASIS.md](LEGAL_BASIS.md).

| Source | Role in this project | Link |
|---|---|---|
| NIST SP 800-88 Rev. 2 | Media sanitisation, including cryptographic erase (supersedes Rev. 1 cited in the paper) | [https://csrc.nist.gov/pubs/sp/800/88/r2/final](https://csrc.nist.gov/pubs/sp/800/88/r2/final) |
| NIST SP 800-38D | Galois/Counter Mode (AES-GCM) | [https://csrc.nist.gov/pubs/sp/800/38/d/final](https://csrc.nist.gov/pubs/sp/800/38/d/final) |
| SoftHSM v2 (OpenDNSSEC) | Software implementation of a PKCS#11 token, default backend of the pilot. BSD-2-Clause | [https://github.com/softhsm/SoftHSMv2](https://github.com/softhsm/SoftHSMv2) |
| OASIS PKCS #11 Technical Committee | Standard interface shared by SoftHSM and hardware security modules | [https://www.oasis-open.org/committees/pkcs11/](https://www.oasis-open.org/committees/pkcs11/) |
| PKCS #11 Specification v3.1, OASIS Standard (23 July 2023) | AES-GCM mechanism, sensitive and non-extractable key attributes used by the pkcs11 backend | [https://docs.oasis-open.org/pkcs11/pkcs11-spec/v3.1/pkcs11-spec-v3.1.html](https://docs.oasis-open.org/pkcs11/pkcs11-spec/v3.1/pkcs11-spec-v3.1.html) |
| pkcs11js v2.1.7 (Peculiar Ventures) | Thin Node.js wrapper around the PKCS#11 C interface, the only runtime dependency, optional and pinned. MIT | [https://github.com/PeculiarVentures/pkcs11js](https://github.com/PeculiarVentures/pkcs11js) |
| graphene-pk11 (Peculiar Ventures) | Higher-level PKCS#11 library by the same maintainer, considered for a later version. MIT | [https://github.com/PeculiarVentures/graphene](https://github.com/PeculiarVentures/graphene) |
| CJEU, EDPS v SRB, C-413/23 P (4 September 2025) | Relative concept of personal data for pseudonymised data | [https://curia.europa.eu/juris/liste.jsf?num=C-413/23](https://curia.europa.eu/juris/liste.jsf?num=C-413/23) |
| CMTA CMTAT v3.0.0 | Security token used unmodified for the registry pilot; last formally audited release (Halborn, 2025). MPL-2.0 | [https://github.com/CMTA/CMTAT/releases/tag/v3.0.0](https://github.com/CMTA/CMTAT/releases/tag/v3.0.0) |
| CMTA DocumentEngine | Reference engine for CMTAT documents; not audited according to CMTA, so not used. Same interface as our engine | [https://github.com/CMTA/DocumentEngine](https://github.com/CMTA/DocumentEngine) |
| OpenZeppelin Contracts v5.4.0 and Contracts Upgradeable v5.4.0 | Access control for the engine; dependencies of CMTAT v3.0.0. MIT | [https://github.com/OpenZeppelin/openzeppelin-contracts](https://github.com/OpenZeppelin/openzeppelin-contracts) |
| forge-std v1.17.0 and Foundry | Solidity tests and deployment scripts. MIT / Apache-2.0 | [https://github.com/foundry-rs/forge-std](https://github.com/foundry-rs/forge-std) |
| Node.js crypto module | AES-256-GCM, SHA-256, Ed25519 and secure randomness, backed by OpenSSL; no third-party crypto code | [https://nodejs.org/api/crypto.html](https://nodejs.org/api/crypto.html) |
| Fedlex | Official publication platform of Swiss federal law; source of every Swiss legal text | [https://www.fedlex.admin.ch/](https://www.fedlex.admin.ch/) |
| EUR-Lex | Official portal of EU law; source of every EU legal text | [https://eur-lex.europa.eu/](https://eur-lex.europa.eu/) |
| Apache License 2.0 | Licence of this repository | [https://www.apache.org/licenses/LICENSE-2.0](https://www.apache.org/licenses/LICENSE-2.0) |
| Developer Certificate of Origin | Sign-off rule for contributions | [https://developercertificate.org/](https://developercertificate.org/) |
| Gitleaks | Secret scanning in CI (MIT licence) | [https://github.com/gitleaks/gitleaks](https://github.com/gitleaks/gitleaks) |
| EDPB Guidelines 02/2025 on blockchain, v2.0 (7 July 2026) | Benchmark for keeping personal data off-chain | [https://www.edpb.europa.eu/system/files/2026-07/edpb_guidelines_202502_blockchain_v2_en.pdf](https://www.edpb.europa.eu/system/files/2026-07/edpb_guidelines_202502_blockchain_v2_en.pdf) |

## Licence compatibility

Own code is Apache-2.0. CMTA libraries are MPL-2.0 (file-level copyleft): they are used unmodified as dependencies. If one of their files is ever modified, that file stays under MPL-2.0 and its source must be published. MIT and Apache-2.0 dependencies are compatible as they are.

All links were checked on 2 December 2026.
