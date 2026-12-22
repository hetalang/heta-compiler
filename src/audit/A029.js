const { ajv } = require('../ajv');
const HetaLevelError = require('../heta-level-error');
const { validateOptions } = require('./utils');

const validate = ajv.compile({type: 'object', additionalProperties: false});

function checkA029({container, logger}, {options, description, severity}) {
  const error = validateOptions(validate, options);
  if (error) {
    const {message, ...details} = error;
    throw new HetaLevelError(
      `Invalid options for check A029: ${message}`,
      {diagnosticCode: 'AUDIT_CHECK_INVALID_OPTIONS', auditCode: 'A029', ...details}
    );
  }

  const list = [];
  for (const [space, namespace] of container.namespaceStorage) {
    for (const {id, num} of namespace.selectByInstanceOf('Const')) {
      if (num < 0) list.push({space, id, path: 'num', value: num});
    }
  }
  const status = list.length ? 'fail' : 'pass';
  const summary = list.map(({space, id, value}) =>
    `${space} / ${id}: Constant value ${value} is negative.`
  ).join('\n');
  logger.log(status === 'fail' ? severity : 'info',
    `[A029] ${description}: ${status.toUpperCase()}` + (summary ? `\n${summary}` : ''),
    {auditCode: 'A029', description, status, summary, details: summary, list});
}

module.exports = checkA029;
