const { ajv } = require('../ajv');
const HetaLevelError = require('../heta-level-error');
const { validateOptions } = require('./utils');

const validate = ajv.compile({type: 'object', additionalProperties: false});

function checkA027({container, logger}, {options, description, severity}) {
  const error = validateOptions(validate, options);
  if (error) {
    const {message, ...details} = error;
    throw new HetaLevelError(
      `Invalid options for check A027: ${message}`,
      {diagnosticCode: 'AUDIT_CHECK_INVALID_OPTIONS', auditCode: 'A027', ...details}
    );
  }

  const scenarioParameters = new Map();
  for (const {model, parameters} of container.scenarioStorage.values()) {
    if (!scenarioParameters.has(model)) scenarioParameters.set(model, new Set());
    for (const id of Object.keys(parameters ?? {})) scenarioParameters.get(model).add(id);
  }

  const list = [];
  for (const [space, namespace] of container.namespaceStorage) {
    const constants = namespace.selectByInstanceOf('Const').filter(({isCore}) => !isCore);
    if (!constants.length) continue;

    const used = new Set(scenarioParameters.get(space));
    for (const component of namespace.values()) {
      for (const id of component.references()) used.add(id);
      for (const id of component.trigger?.dependOn() ?? []) used.add(id);
      for (const [property, requirement] of Object.entries(component.constructor.requirements())) {
        if (requirement.isReference && requirement.targetClass === 'Const' &&
            typeof component[property] === 'string') {
          used.add(component[property]);
        }
      }
    }

    for (const {id} of constants) {
      if (!used.has(id)) list.push({space, id});
    }
  }
  const status = list.length ? 'fail' : 'pass';
  const summary = list.map(({space, id}) => `${space} / ${id}: Unused constant.`).join('\n');
  logger.log(status === 'fail' ? severity : 'info',
    `[A027] ${description}: ${status.toUpperCase()}` + (summary ? `\n${summary}` : ''),
    {auditCode: 'A027', description, status, summary, details: summary, list});
}

module.exports = checkA027;
