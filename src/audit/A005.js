const semver = require('semver');
const { ajv } = require('../ajv');
const HetaLevelError = require('../heta-level-error');
const { validateOptions } = require('./utils');

const validate = ajv.compile({
  type: 'object',
  required: ['versions'],
  additionalProperties: false,
  properties: {
    versions: {type: 'array', minItems: 1, items: {type: 'string', minLength: 1}}
  }
});

function checkA005(builder, { options, description, severity }) {
  const schemaError = validateOptions(validate, options);
  if (schemaError) {
    const {message, ...details} = schemaError;
    throw new HetaLevelError(
      `Invalid options for check A005: ${message}`,
      {diagnosticCode: 'AUDIT_CHECK_INVALID_OPTIONS', auditCode: 'A005', ...details}
    );
  }
  options.versions.forEach((version, index) => {
    if (semver.valid(version) === null) {
      throw new HetaLevelError(
        `Invalid options for check A005: "options.versions[${index}]" must be a valid compiler version, got ${JSON.stringify(version)}.`,
        {diagnosticCode: 'AUDIT_CHECK_INVALID_OPTIONS', auditCode: 'A005', path: `options.versions[${index}]`, version}
      );
    }
  });

  const range = builder.builderVersion;
  const missing = typeof range !== 'string' || range.trim() === '';
  const wildcard = !missing && range.trim() === '*';
  const validRange = !missing && semver.validRange(range, {includePrerelease: true}) !== null;
  const incompatible = validRange
    ? options.versions.filter((version) => !semver.satisfies(version, range, {includePrerelease: true}))
    : [];
  const status = validRange && !wildcard && incompatible.length === 0 ? 'pass' : 'fail';
  const summary = missing
    ? 'Platform builderVersion is missing or empty.'
    : wildcard
      ? 'Platform builderVersion must not be "*"; specify a version range.'
      : !validRange
      ? `Platform builderVersion ${JSON.stringify(range)} is not a valid version range.`
      : incompatible.length ? `Compiler versions not permitted by builderVersion ${JSON.stringify(range)}: ${incompatible.join(', ')}.` : '';
  builder.logger.log(status === 'pass' ? 'info' : severity,
    `[A005] ${description}: ${status.toUpperCase()}` + (summary ? `\n${summary}` : ''),
    {auditCode: 'A005', description, status, summary, builderVersion: range, versions: options.versions, list: incompatible}
  );
}

module.exports = checkA005;
