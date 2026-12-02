// Decision logic for an erasure request (Art. 6 para. 4 and Art. 32 para. 2 lit. c FADP,
// Art. 17 GDPR). Retention duties take precedence while they run (Art. 17 para. 3 lit. b GDPR).

export async function handleErasureRequest({ subjectId, retentionEndsAt, relationshipActive, store, now = new Date() }) {
  if (relationshipActive) {
    return { status: 'retained', reason: 'business relationship still active', until: null };
  }
  if (now < retentionEndsAt) {
    return { status: 'retained', reason: 'statutory retention period running', until: retentionEndsAt.toISOString() };
  }
  const receipt = await store.shred(subjectId, now);
  return {
    status: 'shredded',
    receipt,
    remainsOnLedger: ['salted commitment (unlinkable once the salt is destroyed)', 'token address and its transaction history'],
  };
}
