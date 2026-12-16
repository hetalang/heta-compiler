const { ajv } = require('../ajv');
const HetaLevelError = require('../heta-level-error');
const { validateOptions } = require('./utils');

const validate = ajv.compile({type: 'object', additionalProperties: false});

function checkA034({container, logger}, {options, description, severity}) {
  const error = validateOptions(validate, options);
  if (error) {
    const {message, ...details} = error;
    throw new HetaLevelError(
      `Invalid options for check A034: ${message}`,
      {diagnosticCode: 'AUDIT_CHECK_INVALID_OPTIONS', auditCode: 'A034', ...details}
    );
  }

  const list = [];
  for (const [space, namespace] of container.namespaceStorage) {
    if (namespace.isAbstract) continue;

    for (const process of namespace.selectByInstanceOf('Process')) {
      const netStoichiometry = new Map();
      for (const {targetObj, stoichiometry} of process.actors) {
        if (!targetObj?.isDynamic) continue;
        const total = (netStoichiometry.get(targetObj) ?? 0) + stoichiometry;
        netStoichiometry.set(targetObj, total);
      }
      if ([...netStoichiometry.values()].some((total) => total !== 0)) continue;

      const reason = process.actors.length
        ? 'No dynamic component has nonzero net stoichiometry.'
        : 'No actors are declared.';
      list.push({space, id: process.id, reason});
    }
  }

  const status = list.length ? 'fail' : 'pass';
  const summary = list.map(({space, id, reason}) => `${space} / ${id}: ${reason}`).join('\n');
  logger.log(status === 'fail' ? severity : 'info',
    `[A034] ${description}: ${status.toUpperCase()}` + (summary ? `\n${summary}` : ''),
    {auditCode: 'A034', description, status, summary, details: summary, list});
}

module.exports = checkA034;
