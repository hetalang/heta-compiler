const { ajv } = require('../ajv');
const { Component } = require('../core/component');
const HetaLevelError = require('../heta-level-error');
const { _parsePath } = require('../utils');
const { validateOptions } = require('./utils');

const validate = ajv.compile({
  type: 'object',
  required: ['path', 'allowedValues'],
  additionalProperties: false,
  properties: {
    path: {type: 'string', pattern: '\\S'},
    allowedValues: {
      type: 'array',
      minItems: 1,
      uniqueItems: true,
      items: {type: 'string', pattern: '\\S'}
    }
  }
});

function checkA020({container, logger}, {options, description, severity}) {
  const error = validateOptions(validate, options);
  if (error) {
    const {message, ...details} = error;
    throw new HetaLevelError(
      `Invalid options for check A020: ${message}`,
      {diagnosticCode: 'AUDIT_CHECK_INVALID_OPTIONS', auditCode: 'A020', ...details}
    );
  }

  const {path, allowedValues} = options;
  let parts;
  try {
    parts = _parsePath(path);
  } catch {
    parts = [];
  }
  if (!parts.length || path.split('.').some((part) => part === '')) {
    throw new HetaLevelError(
      'Invalid options for check A020: "options.path" must be a valid path.',
      {diagnosticCode: 'AUDIT_CHECK_INVALID_OPTIONS', auditCode: 'A020', path: 'options.path'}
    );
  }

  const allowed = new Set(allowedValues);
  const list = [];
  for (const [space, namespace] of container.namespaceStorage) {
    for (const component of namespace.values()) {
      if (!(component instanceof Component)) continue;
      const value = parts.reduce((current, key) =>
        current != null && Object.hasOwn(current, key) ? current[key] : undefined, component);
      if (value !== undefined && !allowed.has(value)) {
        list.push({space, id: component.id, path, value});
      }
    }
  }
  const status = list.length ? 'fail' : 'pass';
  const summary = list.map(({space, id, value}) =>
    `${space} / ${id} / ${path}: ${JSON.stringify(value)}, expected one of ${allowedValues.join(', ')}.`
  ).join('\n');
  logger.log(status === 'fail' ? severity : 'info',
    `[A020] ${description}: ${status.toUpperCase()}` + (summary ? `\n${summary}` : ''),
    {auditCode: 'A020', description, status, summary, details: summary, list});
}

module.exports = checkA020;
