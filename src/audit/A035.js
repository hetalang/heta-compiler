const { ajv } = require('../ajv');
const HetaLevelError = require('../heta-level-error');
const { validateOptions } = require('./utils');
const { modelIdentifiers, identifierLocation } = require('./model-identifiers');

const validate = ajv.compile({
  type: 'object',
  required: ['identifiers'],
  additionalProperties: false,
  properties: {
    identifiers: {type: 'array', minItems: 1, uniqueItems: true, items: {type: 'string', pattern: '\\S'}}
  }
});

function checkA035({container, logger}, {options, description, severity}) {
  const error = validateOptions(validate, options);
  if (error) {
    const {message, ...details} = error;
    throw new HetaLevelError(
      `Invalid options for check A035: ${message}`,
      {diagnosticCode: 'AUDIT_CHECK_INVALID_OPTIONS', auditCode: 'A035', ...details}
    );
  }

  const forbidden = new Set(options.identifiers);
  const list = [...modelIdentifiers(container)].filter(({id}) => forbidden.has(id));
  const status = list.length ? 'fail' : 'pass';
  const summary = list.map((item) => `${identifierLocation(item)}: Forbidden identifier.`).join('\n');
  logger.log(status === 'fail' ? severity : 'info',
    `[A035] ${description}: ${status.toUpperCase()}` + (summary ? `\n${summary}` : ''),
    {auditCode: 'A035', description, status, summary, details: summary, list});
}

module.exports = checkA035;
