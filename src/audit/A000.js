const {ajv} = require('../ajv');
const HetaLevelError = require('../heta-level-error');
const {validateOptions} = require('./utils');

const validate = ajv.compile({type: 'object', additionalProperties: false});

function checkA000({logger}, {options, description, severity}, {buildErrors}) {
  const error = validateOptions(validate, options);
  if (error) {
    const {message, ...details} = error;
    throw new HetaLevelError(
      `Invalid options for check A000: ${message}`,
      {diagnosticCode: 'AUDIT_CHECK_INVALID_OPTIONS', auditCode: 'A000', ...details}
    );
  }

  const list = buildErrors.map(({msg, opt}) => ({...opt, message: msg}));
  const status = list.length ? 'fail' : 'pass';
  const summary = list.map(({message}) => message).join('\n');
  logger.log(status === 'fail' ? severity : 'info',
    `[A000] ${description}: ${status.toUpperCase()}` + (summary ? `\n${summary}` : ''),
    {auditCode: 'A000', description, status, summary, list});
}

module.exports = checkA000;
