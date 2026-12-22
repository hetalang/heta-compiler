const checkReferenceField = require('./check-reference-field');

function resolverUrl(value) {
  if (typeof value !== 'string') return;
  const doi = value.trim();
  // Validate the entire value. Each item must represent one DOI.
  if (!/^10\.\d+\/\S+$/.test(doi)) return;
  const segments = doi.split('/');
  if (segments.some((segment) => segment === '.' || segment === '..')) return;
  try {
    return 'https://doi.org/' + segments.map(encodeURIComponent).join('/');
  } catch {
    return;
  }
}

function checkA018(builder, config) {
  checkReferenceField(builder, config, {auditCode: 'A018', label: 'DOI', resolverUrl});
}

module.exports = checkA018;
