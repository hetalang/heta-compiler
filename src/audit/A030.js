const {ajv} = require('../ajv');
const HetaLevelError = require('../heta-level-error');
const {validateOptions} = require('./utils');

const validate = ajv.compile({type: 'object', additionalProperties: false});

function checkA030({container, logger}, {options, description, severity}) {
  const error = validateOptions(validate, options);
  if (error) {
    const {message, ...details} = error;
    throw new HetaLevelError(
      `Invalid options for check A030: ${message}`,
      {diagnosticCode: 'AUDIT_CHECK_INVALID_OPTIONS', auditCode: 'A030', ...details}
    );
  }

  const list = [];
  for (const [space, namespace] of container.namespaceStorage) {
    if (namespace.isAbstract) continue;

    for (const reaction of namespace.selectByInstanceOf('Reaction')) {
      if (!reaction.hasExplicitModifiers || !reaction.assignments.ode_) continue;

      const declared = new Set(reaction.modifiers.map(({target}) => target));
      const inferred = new Set(reaction.calculateModifiers().map(({target}) => target));
      const missing = [...inferred].filter((id) => !declared.has(id));
      const declaredOnly = [...declared].filter((id) => !inferred.has(id));
      if (missing.length || declaredOnly.length) {
        list.push({space, id: reaction.id, path: 'modifiers', missing, declaredOnly});
      }
    }
  }

  const status = list.length ? 'fail' : 'pass';
  const details = list.flatMap(({space, id, missing, declaredOnly}) => {
    const lines = [];
    if (missing.length) lines.push(`${space} / ${id}: Missing from explicit modifiers: ${missing.join(', ')}.`);
    if (declaredOnly.length) lines.push(`${space} / ${id}: Declared only: ${declaredOnly.join(', ')}.`);
    return lines;
  }).join('\n');
  logger.log(status === 'fail' ? severity : 'info',
    `[A030] ${description}: ${status.toUpperCase()}` + (details ? `\n${details}` : ''),
    {auditCode: 'A030', description, status, summary: details, details, list});
}

module.exports = checkA030;
