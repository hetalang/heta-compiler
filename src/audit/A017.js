const { ajv } = require('../ajv');
const HetaLevelError = require('../heta-level-error');
const { validateOptions } = require('./utils');
const logUnavailable = require('./log-unavailable');

const validate = ajv.compile({type: 'object', additionalProperties: false});

function checkA017({container, logger}, {options, description, severity}) {
  const error = validateOptions(validate, options);
  if (error) {
    const {message, ...details} = error;
    throw new HetaLevelError(
      `Invalid options for check A017: ${message}`,
      {diagnosticCode: 'AUDIT_CHECK_INVALID_OPTIONS', auditCode: 'A017', ...details}
    );
  }

  const list = [];
  const skipped = [];
  let compared = false;
  for (const [space, namespace] of container.namespaceStorage) {
    if (namespace.isAbstract) continue;
    for (const reaction of namespace.selectByInstanceOf('Reaction')) {
      if (!reaction.modifiers.length) continue;
      const allowed = new Set(reaction.actors.map(({targetObj}) => targetObj?.compartmentObj).filter(Boolean));
      if (reaction.compartmentObj) allowed.add(reaction.compartmentObj);
      const location = {space, id: reaction.id};
      const allowedCompartments = [...allowed].map(({id}) => id);
      if (!allowed.size) skipped.push(location);
      for (const [index, modifier] of reaction.modifiers.entries()) {
        const compartment = modifier.targetObj?.compartmentObj;
        const finding = {...location, path: `modifiers[${index}]`, modifier: modifier.target, allowedCompartments};
        if (!compartment) {
          list.push({...finding, message: `Modifier "${modifier.target}" has no compartment.`});
        } else if (allowed.size) {
          compared = true;
          if (!allowed.has(compartment)) {
            list.push({...finding, compartment: compartment.id,
              message: `Modifier "${modifier.target}" is in "${compartment.id}". Allowed compartments: ${allowedCompartments.join(', ')}.`});
          }
        }
      }
    }
  }

  let status = 'pass';
  if (list.length) status = 'fail';
  else if (skipped.length && !compared) status = 'skipped';
  const summary = status === 'pass' ? '' : [
    ...list.map(({space, id, message}) => `${space} / ${id}: ${message}`),
    ...skipped.map(({space, id}) => `${space} / ${id}: No compartment available for comparison.`)
  ].join('\n');
  if (status === 'skipped') {
    logUnavailable(logger, {auditCode: 'A017', description, severity, summary, details: summary, skipped});
    return;
  }
  logger.log(status === 'fail' ? severity : 'info',
    `[A017] ${description}: ${status.toUpperCase()}` + (summary ? `\n${summary}` : ''),
    {auditCode: 'A017', description, status, summary, details: summary, list, skipped});
}

module.exports = checkA017;
