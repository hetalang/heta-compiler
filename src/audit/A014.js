const { ajv } = require('../ajv');
const HetaLevelError = require('../heta-level-error');
const { validateOptions } = require('./utils');

const validate = ajv.compile({type: 'object', additionalProperties: false});
const diagnosticCodes = new Set(['UNIT_TERM_MISMATCH', 'UNIT_TERM_UNCOMPUTABLE']);

function checkA014(builder, { options, description, severity }) {
  const schemaError = validateOptions(validate, options);
  if (schemaError) {
    const {message, ...details} = schemaError;
    throw new HetaLevelError(
      `Invalid options for check A014: ${message}`,
      {diagnosticCode: 'AUDIT_CHECK_INVALID_OPTIONS', auditCode: 'A014', ...details}
    );
  }

  const list = builder.container.defaultLogs
    .filter(({opt}) => diagnosticCodes.has(opt?.diagnosticCode) && !opt.format)
    .map(({msg, opt}) => ({...opt, message: msg}));
  const status = list.length ? 'fail' : 'pass';
  const summary = list.map(({message}) => message).join('\n');
  builder.logger.log(status === 'pass' ? 'info' : severity,
    `[A014] ${description}: ${status.toUpperCase()}` + (summary ? `\n${summary}` : ''),
    {auditCode: 'A014', description, status, summary, list});
}

module.exports = checkA014;
