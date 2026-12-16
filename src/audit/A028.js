const { ajv } = require('../ajv');
const HetaLevelError = require('../heta-level-error');
const { validateOptions } = require('./utils');

const validate = ajv.compile({type: 'object', additionalProperties: false});

function checkA028({container, logger}, {options, description, severity}) {
  const error = validateOptions(validate, options);
  if (error) {
    const {message, ...details} = error;
    throw new HetaLevelError(
      `Invalid options for check A028: ${message}`,
      {diagnosticCode: 'AUDIT_CHECK_INVALID_OPTIONS', auditCode: 'A028', ...details}
    );
  }

  const list = [];
  for (const [space, namespace] of container.namespaceStorage) {
    if (namespace.isAbstract) continue;

    const participants = new Set();
    for (const reaction of namespace.selectByInstanceOf('Reaction')) {
      for (const {target, stoichiometry} of reaction.actors) {
        if (stoichiometry !== 0) participants.add(target);
      }
      for (const {target} of reaction.modifiers) participants.add(target);
    }

    for (const {id} of namespace.selectByInstanceOf('Species')) {
      if (!participants.has(id)) list.push({space, id});
    }
  }

  const status = list.length ? 'fail' : 'pass';
  const summary = list.map(({space, id}) => `${space} / ${id}: No reaction participation.`).join('\n');
  logger.log(status === 'fail' ? severity : 'info',
    `[A028] ${description}: ${status.toUpperCase()}` + (summary ? `\n${summary}` : ''),
    {auditCode: 'A028', description, status, summary, details: summary, list});
}

module.exports = checkA028;
