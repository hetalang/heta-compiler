const semver = require('semver');
const {version} = require('../../package.json');
const {ajv} = require('../ajv');
const HetaLevelError = require('../heta-level-error');
const {validateOptions} = require('./utils');

const validate = ajv.compile({
  type: 'object',
  required: ['builderVersion'],
  additionalProperties: false,
  properties: {builderVersion: {type: 'string', pattern: '\\S'}}
});

function checkP001({logger}, {options, description, severity}) {
  const error = validateOptions(validate, options);
  if (error) {
    const {message, ...details} = error;
    throw new HetaLevelError(
      `Invalid options for check P001: ${message}`,
      {diagnosticCode: 'AUDIT_CHECK_INVALID_OPTIONS', auditCode: 'P001', ...details}
    );
  }

  const {builderVersion} = options;
  const semverOptions = {includePrerelease: true};
  if (semver.validRange(builderVersion, semverOptions) === null) {
    throw new HetaLevelError(
      `Invalid options for check P001: "options.builderVersion" must be a valid version range, got ${JSON.stringify(builderVersion)}.`,
      {diagnosticCode: 'AUDIT_CHECK_INVALID_OPTIONS', auditCode: 'P001', path: 'options.builderVersion'}
    );
  }

  const status = semver.satisfies(version, builderVersion, semverOptions) ? 'pass' : 'fail';
  const summary = status === 'fail'
    ? `Running Heta Compiler version ${version} does not satisfy the audit version requirement ${JSON.stringify(builderVersion)}.`
    : '';
  logger.log(status === 'fail' ? severity : 'info',
    `[P001] ${description}: ${status.toUpperCase()}` + (summary ? `\n${summary}` : ''),
    {auditCode: 'P001', description, status, summary, version, builderVersion});
}

module.exports = checkP001;
