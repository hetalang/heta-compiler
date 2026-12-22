const { ajv } = require('../ajv');
const HetaLevelError = require('../heta-level-error');
const { validateOptions } = require('./utils');

const validate = ajv.compile({
  type: 'object',
  required: ['maxDepth'],
  additionalProperties: false,
  properties: {maxDepth: {type: 'integer', minimum: 0}}
});

function checkA022({container, logger}, {options, description, severity}) {
  const error = validateOptions(validate, options);
  if (error) {
    const {message, ...details} = error;
    throw new HetaLevelError(
      `Invalid options for check A022: ${message}`,
      {diagnosticCode: 'AUDIT_CHECK_INVALID_OPTIONS', auditCode: 'A022', ...details}
    );
  }

  const {maxDepth} = options;
  const list = [];
  for (const [space, namespace] of container.namespaceStorage) {
    if (namespace.isAbstract) continue;
    for (const context of ['start_', 'ode_']) {
      const dependencies = new Map();
      for (const component of namespace.sortExpressionsByContext(context)) {
        if (!component.instanceOf('Record')) continue;
        let depth = 0;
        let next;
        for (const id of component.dependOn(context)) {
          const candidateDepth = 1 + (dependencies.get(id)?.depth ?? 0);
          if (candidateDepth > depth) {
            depth = candidateDepth;
            next = id;
          }
        }
        dependencies.set(component.id, {depth, next});
        if (depth <= maxDepth) continue;

        const chain = [component.id];
        for (let id = next; id !== undefined; id = dependencies.get(id)?.next) {
          chain.push(id);
        }
        list.push({space, id: component.id, context, depth, chain});
      }
    }
  }
  const status = list.length ? 'fail' : 'pass';
  const summary = list.map(({space, context, depth, chain}) =>
    `${space} / ${context}: ${chain.join(' -> ')} (depth ${depth}, limit ${maxDepth}).`
  ).join('\n');
  logger.log(status === 'fail' ? severity : 'info',
    `[A022] ${description}: ${status.toUpperCase()}` + (summary ? `\n${summary}` : ''),
    {auditCode: 'A022', description, status, summary, details: summary, list});
}

module.exports = checkA022;
