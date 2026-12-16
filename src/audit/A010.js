const {ajv} = require('../ajv');
const HetaLevelError = require('../heta-level-error');
const {validateOptions} = require('./utils');

const validate = ajv.compile({type: 'object', additionalProperties: false});
const diagnosticCodes = new Set([
  'EXPORT_NO_MATCHING_NAMESPACES',
  'DBSOLVE_CEVENT_CONVERTED_TO_DEVENT',
  'SBML_TIME_EVENT_CONVERTED_TO_DEVENT',
  'SBML_CEVENT_CONVERTED_TO_DEVENT',
  'MRGSOLVE_EVENT_STABILITY_RISK',
  'UNIT_CONVERSION_UNAVAILABLE',
  'UNIT_PREFIX_UNAVAILABLE'
]);

function checkA010({container, logger}, {options, description, severity}) {
  const error = validateOptions(validate, options);
  if (error) {
    const {message, ...details} = error;
    throw new HetaLevelError(
      `Invalid options for check A010: ${message}`,
      {diagnosticCode: 'AUDIT_CHECK_INVALID_OPTIONS', auditCode: 'A010', ...details}
    );
  }

  const list = container.defaultLogs
    .filter(({level, opt}) => level === 'warn' && diagnosticCodes.has(opt?.diagnosticCode))
    .map(({msg, opt}) => ({...opt, message: msg}));
  const status = list.length ? 'fail' : 'pass';
  const summary = list.map(({message}) => message).join('\n');
  logger.log(status === 'fail' ? severity : 'info',
    `[A010] ${description}: ${status.toUpperCase()}` + (summary ? `\n${summary}` : ''),
    {auditCode: 'A010', description, status, summary, list});
}

module.exports = checkA010;
