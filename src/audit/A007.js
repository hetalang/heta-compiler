const { ajv } = require('../ajv');
const HetaLevelError = require('../heta-level-error');
const { validateOptions } = require('./utils');

const validate = ajv.compile({type: 'object', additionalProperties: false});

function checkA007({container, logger}, {options, description, severity}) {
  const error = validateOptions(validate, options);
  if (error) {
    const {message, ...details} = error;
    throw new HetaLevelError(
      `Invalid options for check A007: ${message}`,
      {diagnosticCode: 'AUDIT_CHECK_INVALID_OPTIONS', auditCode: 'A007', ...details}
    );
  }

  const list = container.defaultLogs
    .filter(({opt}) => opt?.diagnosticCode === 'COMPONENT_REPLACED')
    .map(({msg, opt}) => ({...opt, message: msg}));
  const status = list.length ? 'fail' : 'pass';
  const summary = list.map(({message}) => message).join('\n');
  logger.log(status === 'fail' ? severity : 'info',
    `[A007] ${description}: ${status.toUpperCase()}` + (summary ? `\n${summary}` : ''),
    {auditCode: 'A007', description, status, summary, list});
}

module.exports = checkA007;
