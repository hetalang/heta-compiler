const HetaLevelError = require('../heta-level-error');
const {_parsePath} = require('../utils');

function reportM004({container, logger}, {description = 'Constants grouped by source method', questions = [], options = {}}) {
  const {path = 'aux.method'} = options;
  let parts;
  try {
    parts = _parsePath(path);
  } catch {
    parts = [];
  }
  if (!parts.length || path.split('.').some((part) => part === '')) {
    throw new HetaLevelError(
      'Invalid options for check M004: "options.path" must be a valid path.',
      {diagnosticCode: 'AUDIT_CHECK_INVALID_OPTIONS', auditCode: 'M004', path: 'options.path'}
    );
  }

  const list = [];
  for (const [space, namespace] of container.namespaceStorage) {
    const groups = new Map();
    for (const constant of namespace.selectByInstanceOf('Const')) {
      const {id, isCore, notes, aux} = constant;
      if (isCore) continue;

      const value = parts.reduce((current, key) =>
        current != null && Object.hasOwn(current, key) ? current[key] : undefined, constant);
      const method = typeof value === 'string' && !value.trim() ? null : value ?? null;
      const key = JSON.stringify(method);
      if (!groups.has(key)) groups.set(key, {space, method, constants: []});
      groups.get(key).constants.push({id, notes, doi: aux?.doi, pmid: aux?.pmid});
    }

    for (const group of groups.values()) {
      list.push({...group, count: group.constants.length});
    }
  }

  const rows = list.flatMap(({space, method, count, constants}) => {
    const label = typeof method === 'string' ? method : method === null ? 'No method' : JSON.stringify(method);
    const heading = `${space} / ${label} (${count}): ${constants.map(({id}) => id).join(', ')}`;
    const details = constants.flatMap(({id, notes, doi, pmid}) => {
      const fields = [];
      if (method === 'assumed') fields.push(`notes: ${JSON.stringify(notes || '—')}`);
      if (method === 'taken' || method === 'fitted' || doi != null || pmid != null) {
        fields.push(`DOI: ${JSON.stringify(doi ?? '—')}`, `PMID: ${JSON.stringify(pmid ?? '—')}`);
      }
      return fields.length ? [`  ${id} | ${fields.join(' | ')}`] : [];
    });
    return [heading, ...details];
  });
  const details = (rows.length ? rows : ['No model constants.']).join('\n');
  const summary = [...questions.map((question) => `- ${question}`), details].join('\n');
  logger.info(`[M004] ${description}: MANUAL\n${summary}`,
    {auditCode: 'M004', description, status: 'manual', questions, summary, details, list});
}

module.exports = reportM004;
