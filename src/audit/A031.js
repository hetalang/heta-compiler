const { ajv } = require('../ajv');
const HetaLevelError = require('../heta-level-error');
const { validateOptions } = require('./utils');

const validate = ajv.compile({type: 'object', additionalProperties: false});

function checkA031({container, logger}, {options, description, severity}) {
  const error = validateOptions(validate, options);
  if (error) {
    const {message, ...details} = error;
    throw new HetaLevelError(
      `Invalid options for check A031: ${message}`,
      {diagnosticCode: 'AUDIT_CHECK_INVALID_OPTIONS', auditCode: 'A031', ...details}
    );
  }

  const scenarioObservables = new Map();
  for (const {model, observables} of container.scenarioStorage.values()) {
    if (!scenarioObservables.has(model)) scenarioObservables.set(model, new Set());
    for (const id of observables ?? []) scenarioObservables.get(model).add(id);
  }

  const list = [];
  for (const [space, namespace] of container.namespaceStorage) {
    if (namespace.isAbstract) continue;

    const used = new Set(scenarioObservables.get(space));
    for (const component of namespace.values()) {
      const {id, assignments, trigger, output, compartment, actors, modifiers} = component;
      if (output) used.add(id);
      for (const expression of [...Object.values(assignments ?? {}), trigger]) {
        for (const dependency of expression?.dependOn() ?? []) {
          if (dependency !== id) used.add(dependency);
        }
      }
      if (compartment !== undefined) used.add(compartment);
      for (const {target, stoichiometry} of actors ?? []) {
        if (target === id || stoichiometry === 0) continue;
        used.add(id);
        used.add(target);
      }
      for (const {target} of modifiers ?? []) used.add(target);
    }

    for (const {id, isCore} of namespace.selectByInstanceOf('Record')) {
      if (!isCore && !used.has(id)) list.push({space, id});
    }
  }

  const status = list.length ? 'fail' : 'pass';
  const summary = list.map(({space, id}) => `${space} / ${id}: Unused record.`).join('\n');
  logger.log(status === 'fail' ? severity : 'info',
    `[A031] ${description}: ${status.toUpperCase()}` + (summary ? `\n${summary}` : ''),
    {auditCode: 'A031', description, status, summary, details: summary, list});
}

module.exports = checkA031;
