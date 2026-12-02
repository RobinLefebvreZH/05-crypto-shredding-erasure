# Architecture

## Data placement

| Store | Contains | After shredding |
|---|---|---|
| Ledger | Balances by address, compliance flags, one salted commitment per investor | Commitment unlinkable; address history remains |
| Off-chain store | Investor record encrypted under a per-investor key | Ciphertext unreadable, then deleted with backups |
| Key management (HSM or threshold KMS) | Data keys and salts | Destroyed, with a receipt |

## On-chain registry

An unmodified CMTAT v3.0.0 token is deployed with `CommitmentDocumentEngine` as its document engine. For each investor the engine holds:

- a name of 64 hex characters, `SHA-256(domain || salt)`, so the name too becomes unlinkable once the salt is destroyed;
- the salted commitment as the document hash;
- no URI, since a link to an off-chain location could itself point to the person.

Names can be read in pages with `documentCount` and `getDocumentNames(start, limit)`.

At shredding time the entry is removed from current state. Earlier transactions and events remain on the ledger, which is why both values are derived from the salt and nothing else.

## Life cycle

1. **Onboarding**: identify, encrypt the record, write the commitment on-chain, compute the retention date.
2. **Relationship**: decrypt when needed for business, tax or regulatory purposes.
3. **Retention**: at least ten years after the end of the relationship; access restricted to legal and compliance staff.
4. **Shredding**: destroy key and salt, delete the ciphertext, log the destruction.

## What remains, and what to say to the investor

The token address and its history stay on the ledger, and so does the salted commitment. The confirmation sent to the investor should state this plainly, together with the fact that neither can be linked to the investor by the institution any longer. Addresses may still be linkable by third parties such as exchanges, which is why fresh addresses per investment are recommended.

Full legal texts: [LEGAL_BASIS.md](LEGAL_BASIS.md). Open points: [OPEN_QUESTIONS.md](OPEN_QUESTIONS.md).
