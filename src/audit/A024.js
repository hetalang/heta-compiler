const { ajv } = require('../ajv');
const HetaLevelError = require('../heta-level-error');
const { validateOptions } = require('./utils');

const validate = ajv.compile({type: 'object', additionalProperties: false});

function checkA024({container, logger}, {options, description, severity}) {
  const error = validateOptions(validate, options);
  if (error) {
    const {message, ...details} = error;
    throw new HetaLevelError(
      `Invalid options for check A024: ${message}`,
      {diagnosticCode: 'AUDIT_CHECK_INVALID_OPTIONS', auditCode: 'A024', ...details}
    );
  }

  const {namespaceStorage, unitDefStorage, functionDefStorage} = container;
  const ids = new Set([...unitDefStorage.keys(), ...functionDefStorage.keys()]);
  const componentSpaces = new Map();
  for (const [space, namespace] of namespaceStorage) {
    for (const id of namespace.keys()) {
      if (!ids.has(id)) continue;
      if (!componentSpaces.has(id)) componentSpaces.set(id, []);
      componentSpaces.get(id).push(space);
    }
  }

  const list = [];
  for (const id of ids) {
    const spaces = componentSpaces.get(id) ?? [];
    const kinds = [];
    if (spaces.length) kinds.push('component');
    if (unitDefStorage.has(id)) kinds.push('unit');
    if (functionDefStorage.has(id)) kinds.push('function');
    if (kinds.length > 1) list.push({id, kinds, spaces});
  }
  const status = list.length ? 'fail' : 'pass';
  const summary = list.map(({id, kinds, spaces}) => {
    const labels = kinds.map((kind) => kind === 'component' ? `component in ${spaces.join(', ')}` : kind);
    return `${id}: ${labels.join(' / ')}.`;
  }).join('\n');
  logger.log(status === 'fail' ? severity : 'info',
    `[A024] ${description}: ${status.toUpperCase()}` + (summary ? `\n${summary}` : ''),
    {auditCode: 'A024', description, status, summary, details: summary, list});
}

module.exports = checkA024;
