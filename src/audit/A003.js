const semver = require('semver');
const { ajv } = require('../ajv');
const HetaLevelError = require('../heta-level-error');
const { validateOptions } = require('./utils');

const validate = ajv.compile({
  type: 'object',
  required: ['formats'],
  additionalProperties: false,
  properties: {
    formats: {
      type: 'array',
      minItems: 1,
      items: {type: 'string', enum: ['semver', 'date', 'date-revision']}
    }
  }
});

function isDate(value, withRevision) {
  const pattern = withRevision
    ? /^\d{4}-\d{2}-\d{2}-\d+$/
    : /^\d{4}-\d{2}-\d{2}$/;
  const match = pattern.exec(value);
  return match !== null && match[0] === value;
}

function checkA003(builder, { options, description, severity }) {
  const schemaError = validateOptions(validate, options);
  if (schemaError) {
    const {message, ...details} = schemaError;
    throw new HetaLevelError(
      `Invalid options for check A003: ${message}`,
      {diagnosticCode: 'AUDIT_CHECK_INVALID_OPTIONS', auditCode: 'A003', ...details}
    );
  }

  const { version } = builder;
  const matches = typeof version === 'string' && options.formats.some((format) => {
    if (format === 'semver') return semver.valid(version) !== null;
    return isDate(version, format === 'date-revision');
  });
  const status = matches ? 'pass' : 'fail';
  const summary = matches ? '' : `Version ${version === undefined ? 'is missing' : JSON.stringify(version)}; expected ${options.formats.join(', ')}.`;
  builder.logger.log(status === 'pass' ? 'info' : severity,
    `[A003] ${description}: ${status.toUpperCase()}` + (summary ? `\n${summary}` : ''),
    {auditCode: 'A003', description, status, summary, version, formats: options.formats}
  );
}

module.exports = checkA003;
