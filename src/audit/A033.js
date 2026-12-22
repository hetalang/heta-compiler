const { ajv } = require('../ajv');
const HetaLevelError = require('../heta-level-error');
const { validateOptions } = require('./utils');

const validate = ajv.compile({type: 'object', additionalProperties: false});
const diagnosticCodes = new Set(['MISSING_ASSIGNMENT_SWITCHER', 'INVALID_ASSIGNMENT_SWITCHER_CLASS']);

function checkA033({container, logger}, {options, description, severity}) {
  const error = validateOptions(validate, options);
  if (error) {
    const {message, ...details} = error;
    throw new HetaLevelError(
      `Invalid options for check A033: ${message}`,
      {diagnosticCode: 'AUDIT_CHECK_INVALID_OPTIONS', auditCode: 'A033', ...details}
    );
  }

  const list = container.defaultLogs
    .filter(({opt}) => diagnosticCodes.has(opt?.diagnosticCode))
    .map(({msg, opt}) => ({...opt, reason: msg}));

  const status = list.length ? 'fail' : 'pass';
  const summary = list.map(({space, id, path, reason}) => `${space} / ${id} / ${path}: ${reason}`).join('\n');
  logger.log(status === 'fail' ? severity : 'info',
    `[A033] ${description}: ${status.toUpperCase()}` + (summary ? `\n${summary}` : ''),
    {auditCode: 'A033', description, status, summary, details: summary, list});
}

module.exports = checkA033;
