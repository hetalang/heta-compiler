const { ajv } = require('../ajv');
const HetaLevelError = require('../heta-level-error');
const { validateOptions } = require('./utils');

const validate = ajv.compile({type: 'object', additionalProperties: false});

function checkA032({container, logger}, {options, description, severity}) {
  const error = validateOptions(validate, options);
  if (error) {
    const {message, ...details} = error;
    throw new HetaLevelError(
      `Invalid options for check A032: ${message}`,
      {diagnosticCode: 'AUDIT_CHECK_INVALID_OPTIONS', auditCode: 'A032', ...details}
    );
  }

  const list = [];
  for (const [space, namespace] of container.namespaceStorage) {
    if (namespace.isAbstract) continue;

    const scopes = new Set();
    for (const {assignments} of namespace.selectByInstanceOf('Record')) {
      for (const scope of Object.keys(assignments)) scopes.add(scope);
    }
    scopes.delete('start_');
    scopes.delete('ode_');

    for (const switcher of namespace.selectByInstanceOf('_Switcher')) {
      if (!switcher.instanceOf('StopSwitcher') && !scopes.has(switcher.id)) {
        list.push({space, id: switcher.id});
      }
    }
  }

  const status = list.length ? 'fail' : 'pass';
  const summary = list.map(({space, id}) => `${space} / ${id}: No model assignments use this switcher.`).join('\n');
  logger.log(status === 'fail' ? severity : 'info',
    `[A032] ${description}: ${status.toUpperCase()}` + (summary ? `\n${summary}` : ''),
    {auditCode: 'A032', description, status, summary, details: summary, list});
}

module.exports = checkA032;
