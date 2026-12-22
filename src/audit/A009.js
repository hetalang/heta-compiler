const path = require('path');
const { ajv } = require('../ajv');
const HetaLevelError = require('../heta-level-error');
const { validateOptions } = require('./utils');
const logUnavailable = require('./log-unavailable');

const validate = ajv.compile({
  type: 'object',
  required: ['allowedSourceDirs'],
  additionalProperties: false,
  properties: {
    allowedSourceDirs: {type: 'array', minItems: 1, items: {type: 'string', pattern: '\\S'}}
  }
});

function checkA009(builder, { options, description, severity }) {
  const schemaError = validateOptions(validate, options);
  if (schemaError) {
    const {message, ...details} = schemaError;
    throw new HetaLevelError(
      `Invalid options for check A009: ${message}`,
      {diagnosticCode: 'AUDIT_CHECK_INVALID_OPTIONS', auditCode: 'A009', ...details}
    );
  }

  const dirs = options.allowedSourceDirs.map((dir, index) => {
    const prefix = path.normalize(dir + path.sep);
    if (path.isAbsolute(prefix) || prefix === '.' + path.sep || prefix.startsWith('..' + path.sep)) {
      const optionPath = `options.allowedSourceDirs[${index}]`;
      throw new HetaLevelError(
        `Invalid options for check A009: "${optionPath}" must name a directory inside the project.`,
        {diagnosticCode: 'AUDIT_CHECK_INVALID_OPTIONS', auditCode: 'A009', path: optionPath}
      );
    }
    return prefix;
  });
  if (!builder.sourceFiles) {
    const summary = 'Source files are unavailable because module loading has not run.';
    logUnavailable(builder.logger, {auditCode: 'A009', description, severity, summary});
    return;
  }

  const entry = path.normalize(builder.importModule.source);
  // If allowed directories overlap, the outermost one covers all valid includes.
  const root = dirs.sort((a, b) => a.length - b.length).find((dir) => entry.startsWith(dir));
  const outside = root ? [...builder.sourceFiles].filter((file) => !file.startsWith(root)) : [entry];
  const status = outside.length ? 'fail' : 'pass';
  let summary = '';
  if (!root) {
    summary = `Entry module "${entry}" must be under one of: ${options.allowedSourceDirs.join(', ')}.`;
  } else if (outside.length) {
    summary = `Source files outside "${root}": ${outside.join(', ')}.`;
  }
  builder.logger.log(status === 'pass' ? 'info' : severity,
    `[A009] ${description}: ${status.toUpperCase()}` + (summary ? `\n${summary}` : ''),
    {auditCode: 'A009', description, status, summary, list: outside}
  );
}

module.exports = checkA009;
