// Earliest date on which an investor record may be shredded.
//
// Art. 7 para. 3 AMLA (GwG/LBA): documents are kept for at least ten years after the end
//   of the business relationship or the completion of the transaction.
// Art. 958f para. 1 CO: accounting records and vouchers are kept for ten years, starting
//   at the end of the financial year.
// Both texts are reproduced in full in docs/LEGAL_BASIS.md.
//
// Tax limitation periods and contractual claims can extend these dates. They are not
// modelled here and must be added by the operator (see docs/OPEN_QUESTIONS.md).

const YEARS = 10;

function addYearsUtc(date, years) {
  const d = new Date(date.getTime());
  d.setUTCFullYear(d.getUTCFullYear() + years);
  return d;
}

function assertDate(value, name) {
  if (!(value instanceof Date) || Number.isNaN(value.getTime())) throw new TypeError(`${name} must be a valid Date`);
}

export function retentionEnd({ relationshipEnd, lastFinancialYearEnd }) {
  assertDate(relationshipEnd, 'relationshipEnd');
  assertDate(lastFinancialYearEnd, 'lastFinancialYearEnd');
  const amla = addYearsUtc(relationshipEnd, YEARS);
  const co = addYearsUtc(lastFinancialYearEnd, YEARS);
  return amla > co ? amla : co;
}
