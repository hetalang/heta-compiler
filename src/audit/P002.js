const {ajv} = require('../ajv');
const HetaLevelError = require('../heta-level-error');
const {validateOptions} = require('./utils');

const validate = ajv.compile({type: 'object', additionalProperties: false});

function checkP002({logger}, {options, description, severity}, {overrides, checkGroups}) {
  const error = validateOptions(validate, options);
  if (error) {
    const {message, ...details} = error;
    throw new HetaLevelError(
      `Invalid options for check P002: ${message}`,
      {diagnosticCode: 'AUDIT_CHECK_INVALID_OPTIONS', auditCode: 'P002', ...details}
    );
  }

  const list = [];
  for (const [group, checks] of checkGroups) {
    for (const id of Object.keys(overrides[group] ?? {})) {
      if (!Object.hasOwn(checks, id)) list.push({checkId: id, path: `${group}.${id}`});
    }
  }

  const status = list.length ? 'fail' : 'pass';
  const summary = list.map(({checkId, path}) => `Unknown audit check "${checkId}" at "${path}".`).join('\n');
  logger.log(status === 'fail' ? severity : 'info',
    `[P002] ${description}: ${status.toUpperCase()}` + (summary ? `\n${summary}` : ''),
    {auditCode: 'P002', description, status, summary, list, ...(list.length ? {diagnosticCode: 'AUDIT_CONFIG_UNKNOWN_CHECK'} : {})});
}

module.exports = checkP002;
