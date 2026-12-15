const { ajv } = require('../ajv');
const HetaLevelError = require('../heta-level-error');
const { validateOptions } = require('./utils');

const validate = ajv.compile({type: 'object', additionalProperties: false});

function checkA008(builder, { options, description, severity }) {
  const schemaError = validateOptions(validate, options);
  if (schemaError) {
    const {message, ...details} = schemaError;
    throw new HetaLevelError(
      `Invalid options for check A008: ${message}`,
      {diagnosticCode: 'LINTER_CHECK_INVALID_OPTIONS', auditCode: 'A008', ...details}
    );
  }

  if (!builder.options.unitsCheck) {
    const summary = 'Unit consistency checks were skipped because unitsCheck is disabled.';
    builder.logger.info(`[A008] ${description}: SKIPPED\n${summary}`,
      {auditCode: 'A008', status: 'skipped', summary, list: []});
    return;
  }

  const missing = builder.container.defaultLogs
    .filter((event) => event.opt?.diagnosticCode === 'UNDEFINED_TIME_UNIT')
    .map((event) => ({space: event.opt.space, id: event.opt.id, path: event.opt.path}));
  const status = missing.length ? 'fail' : 'pass';
  const summary = missing.length
    ? `Time scales without units: ${missing.map(({space, id}) => `${space} / ${id}`).join(', ')}.`
    : '';
  builder.logger.log(status === 'pass' ? 'info' : severity,
    `[A008] ${description}: ${status.toUpperCase()}` + (summary ? `\n${summary}` : ''),
    {auditCode: 'A008', status, summary, list: missing});
}

module.exports = checkA008;
