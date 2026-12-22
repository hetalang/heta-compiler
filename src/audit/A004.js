const { ajv } = require('../ajv');
const HetaLevelError = require('../heta-level-error');
const { validateOptions } = require('./utils');

const validate = ajv.compile({type: 'object', additionalProperties: false});

function checkA004(builder, { options, description, severity }) {
  const schemaError = validateOptions(validate, options);
  if (schemaError) {
    const {message, ...details} = schemaError;
    throw new HetaLevelError(
      `Invalid options for check A004: ${message}`,
      {diagnosticCode: 'AUDIT_CHECK_INVALID_OPTIONS', auditCode: 'A004', ...details}
    );
  }

  const unitsCheck = builder.options.unitsCheck;
  const status = unitsCheck === true ? 'pass' : 'fail';
  const summary = status === 'pass' ? '' : 'Enable options.unitsCheck in the platform declaration or use --units-check.';
  builder.logger.log(status === 'pass' ? 'info' : severity,
    `[A004] ${description}: ${status.toUpperCase()}` + (summary ? `\n${summary}` : ''),
    {auditCode: 'A004', description, status, summary, unitsCheck}
  );
}

module.exports = checkA004;
