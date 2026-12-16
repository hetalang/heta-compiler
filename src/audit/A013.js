const { ajv } = require('../ajv');
const HetaLevelError = require('../heta-level-error');
const { validateOptions } = require('./utils');
const logUnavailable = require('./log-unavailable');

const validate = ajv.compile({type: 'object', additionalProperties: false});
const diagnosticCodes = new Set([
  'MISSING_UNIT',
  'ODE_UNIT_MISMATCH',
  'UNIT_CALCULATION_FAILED',
  'UNIT_DIMENSIONLESS_REQUIRED',
  'UNIT_EXPONENT_MISMATCH',
  'UNIT_MISMATCH'
]);

function checkA013(builder, { options, description, severity }) {
  const schemaError = validateOptions(validate, options);
  if (schemaError) {
    const {message, ...details} = schemaError;
    throw new HetaLevelError(
      `Invalid options for check A013: ${message}`,
      {diagnosticCode: 'AUDIT_CHECK_INVALID_OPTIONS', auditCode: 'A013', ...details}
    );
  }

  if (!builder.options.unitsCheck) {
    const summary = 'Unit consistency checks were skipped because unitsCheck is disabled.';
    logUnavailable(builder.logger, {auditCode: 'A013', description, severity, summary});
    return;
  }

  const list = builder.container.defaultLogs
    .filter(({opt}) => diagnosticCodes.has(opt?.diagnosticCode) && !opt.format)
    .map(({msg, opt}) => ({...opt, message: msg}));
  const status = list.length ? 'fail' : 'pass';
  const summary = list.map(({message}) => message).join('\n');
  builder.logger.log(status === 'pass' ? 'info' : severity,
    `[A013] ${description}: ${status.toUpperCase()}` + (summary ? `\n${summary}` : ''),
    {auditCode: 'A013', description, status, summary, list});
}

module.exports = checkA013;
