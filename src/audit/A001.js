const { ajv } = require('../ajv');
const HetaLevelError = require('../heta-level-error');
const { validateOptions } = require('./utils');

const filename = {type: 'string', minLength: 1, pattern: '\\S'};
const validate = ajv.compile({
  type: 'object',
  required: ['files'],
  additionalProperties: false,
  properties: {
    files: {
      type: 'array',
      items: {
        anyOf: [filename, {type: 'array', minItems: 1, items: filename}]
      }
    }
  }
});

function checkA001(builder, { options, description, severity }) {
  const schemaError = validateOptions(validate, options);
  if (schemaError) {
    const {message, ...details} = schemaError;
    throw new HetaLevelError(
      `Invalid options for check A001: ${message}`,
      {diagnosticCode: 'AUDIT_CHECK_INVALID_OPTIONS', auditCode: 'A001', ...details}
    );
  }

  const failures = [];
  for (const entry of options.files) {
    const candidates = Array.isArray(entry) ? entry : [entry];
    const attempts = [];
    let satisfied = false;
    for (const file of candidates) {
      try {
        const content = builder.fileReadHandler(file);
        let text;
        if (typeof content === 'string') {
          text = content;
        } else if (content instanceof Uint8Array) {
          text = new TextDecoder('utf-8').decode(content);
        } else {
          throw new TypeError('File read handler must return a string or byte array.');
        }
        if (text.trim().length > 0) {
          satisfied = true;
          break;
        }
        attempts.push({file, reason: 'empty'});
      } catch (error) {
        if (error?.code === 'ENOENT' || error?.code === 'ENOTDIR') {
          attempts.push({file, reason: 'missing'});
        } else {
          attempts.push({file, reason: 'unreadable', detail: error?.message || String(error)});
        }
      }
    }
    if (!satisfied) failures.push({alternatives: attempts});
  }

  const status = failures.length ? 'fail' : 'pass';
  const summary = failures.map(({alternatives}) => alternatives.map(({file, reason, detail}) =>
    `${JSON.stringify(file)}: ${reason}${detail ? ` (${detail})` : ''}`
  ).join('; ')).join('\n');
  builder.logger.log(status === 'pass' ? 'info' : severity,
    `[A001] ${description}: ${status.toUpperCase()}` + (summary ? `\n${summary}` : ''),
    {auditCode: 'A001', description, status, summary, list: failures}
  );
}

module.exports = checkA001;
