const { ajv } = require('../ajv');
const HetaLevelError = require('../heta-level-error');
const { validateOptions } = require('./utils');

const validate = ajv.compile({
  type: 'object',
  required: ['formats'],
  additionalProperties: false,
  properties: {
    formats: {type: 'array', minItems: 1, items: {type: 'string', minLength: 1, pattern: '\\S'}}
  }
});

function checkA006(builder, { options, description, severity }) {
  const schemaError = validateOptions(validate, options);
  if (schemaError) {
    const {message, ...details} = schemaError;
    throw new HetaLevelError(
      `Invalid options for check A006: ${message}`,
      {diagnosticCode: 'AUDIT_CHECK_INVALID_OPTIONS', auditCode: 'A006', ...details}
    );
  }

  const configured = new Set(Object.entries(builder.exportClasses)
    .filter(([, ExportClass]) => builder.exportArray.some((item) => item instanceof ExportClass))
    .map(([format]) => format.toLowerCase()));
  const missing = options.formats.filter((format) => !configured.has(format.toLowerCase()));
  const status = missing.length ? 'fail' : 'pass';
  const summary = missing.length ? `Missing export formats: ${missing.join(', ')}.` : '';
  builder.logger.log(status === 'pass' ? 'info' : severity,
    `[A006] ${description}: ${status.toUpperCase()}` + (summary ? `\n${summary}` : ''),
    {auditCode: 'A006', description, status, summary, list: missing}
  );
}

module.exports = checkA006;
