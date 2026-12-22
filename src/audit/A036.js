const { ajv } = require('../ajv');
const HetaLevelError = require('../heta-level-error');
const { validateOptions } = require('./utils');
const { modelIdentifiers, identifierLocation } = require('./model-identifiers');

const validate = ajv.compile({
  type: 'object',
  required: ['pattern'],
  additionalProperties: false,
  properties: {pattern: {type: 'string', minLength: 1}}
});

function checkA036({container, logger}, {options, description, severity}) {
  const error = validateOptions(validate, options);
  if (error) {
    const {message, ...details} = error;
    throw new HetaLevelError(
      `Invalid options for check A036: ${message}`,
      {diagnosticCode: 'AUDIT_CHECK_INVALID_OPTIONS', auditCode: 'A036', ...details}
    );
  }

  let pattern;
  try {
    pattern = new RegExp(options.pattern);
  } catch (error) {
    throw new HetaLevelError(
      `Invalid options for check A036: "options.pattern" must be a valid regular expression. ${error.message}`,
      {diagnosticCode: 'AUDIT_CHECK_INVALID_OPTIONS', auditCode: 'A036', path: 'options.pattern'}
    );
  }

  const list = [...modelIdentifiers(container)].filter(({id}) => !pattern.test(id));
  const status = list.length ? 'fail' : 'pass';
  const summary = list.map((item) => `${identifierLocation(item)}: Does not match ${pattern}.`).join('\n');
  logger.log(status === 'fail' ? severity : 'info',
    `[A036] ${description}: ${status.toUpperCase()}` + (summary ? `\n${summary}` : ''),
    {auditCode: 'A036', description, status, summary, details: summary, list});
}

module.exports = checkA036;
