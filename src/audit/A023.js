const { ajv } = require('../ajv');
const HetaLevelError = require('../heta-level-error');
const { validateOptions } = require('./utils');

const validate = ajv.compile({
  type: 'object',
  additionalProperties: false,
  properties: {
    checkComponents: {type: 'boolean'},
    checkNamespaces: {type: 'boolean'},
    checkFunctions: {type: 'boolean'},
    checkFunctionArguments: {type: 'boolean'},
    checkUnits: {type: 'boolean'}
  }
});

function findConflicts(ids) {
  const groups = new Map();
  for (const id of ids) {
    const key = id.toLowerCase();
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(id);
  }
  return [...groups.values()].filter((group) => group.length > 1);
}

function checkA023({container, logger}, {options, description, severity}) {
  const error = validateOptions(validate, options);
  if (error) {
    const {message, ...details} = error;
    throw new HetaLevelError(
      `Invalid options for check A023: ${message}`,
      {diagnosticCode: 'AUDIT_CHECK_INVALID_OPTIONS', auditCode: 'A023', ...details}
    );
  }

  const {
    checkComponents = true,
    checkNamespaces = true,
    checkFunctions = true,
    checkFunctionArguments = true,
    checkUnits = false
  } = options;
  const list = [];
  if (checkComponents) {
    for (const [space, namespace] of container.namespaceStorage) {
      for (const ids of findConflicts(namespace.keys())) list.push({space, ids});
    }
  }
  for (const [enabled, kind, storage] of [
    [checkNamespaces, 'namespace', container.namespaceStorage],
    [checkFunctions, 'function', container.functionDefStorage],
    [checkUnits, 'unit', container.unitDefStorage]
  ]) {
    if (!enabled) continue;
    for (const ids of findConflicts(storage.keys())) list.push({kind, ids});
  }
  if (checkFunctionArguments) {
    for (const fn of container.functionDefStorage.values()) {
      for (const ids of findConflicts(fn.arguments ?? [])) {
        list.push({kind: 'function arguments', functionId: fn.id, ids});
      }
    }
  }
  const status = list.length ? 'fail' : 'pass';
  const summary = list.map(({space, kind, functionId, ids}) =>
    `${[space ?? kind, functionId].filter(Boolean).join(' / ')}: ${ids.join(', ')}.`
  ).join('\n');
  logger.log(status === 'fail' ? severity : 'info',
    `[A023] ${description}: ${status.toUpperCase()}` + (summary ? `\n${summary}` : ''),
    {auditCode: 'A023', description, status, summary, details: summary, list});
}

module.exports = checkA023;
