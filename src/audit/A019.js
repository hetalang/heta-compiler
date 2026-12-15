const checkReferenceField = require('./check-reference-field');

function resolverUrl(value) {
  if (typeof value !== 'string' && !Number.isSafeInteger(value)) return;
  const pmid = String(value).trim();
  if (!/^[1-9][0-9]*$/.test(pmid)) return;
  return `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esummary.fcgi?db=pubmed&retmode=json&id=${pmid}`;
}

function checkA019(builder, config) {
  checkReferenceField(builder, config, {auditCode: 'A019', label: 'PMID', resolverUrl, requirePubMedRecord: true});
}

module.exports = checkA019;
