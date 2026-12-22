const { ajv } = require('../ajv');
const HetaLevelError = require('../heta-level-error');
const { validateOptions } = require('./utils');

const validate = ajv.compile({
  type: 'object',
  additionalProperties: false,
  properties: {checkNameless: {type: 'boolean'}}
});

function checkA026({container, logger}, {options, description, severity}) {
  const error = validateOptions(validate, options);
  if (error) {
    const {message, ...details} = error;
    throw new HetaLevelError(
      `Invalid options for check A026: ${message}`,
      {diagnosticCode: 'AUDIT_CHECK_INVALID_OPTIONS', auditCode: 'A026', ...details}
    );
  }

  const {namespaceStorage} = container;
  const checkNameless = options.checkNameless ?? (namespaceStorage.size === 1);
  const list = [];
  for (const [space, namespace] of namespaceStorage) {
    const hasComponents = [...namespace.values()].some((component) =>
      component.id !== 't' || component.className !== 'TimeScale');
    if (hasComponents) continue;
    if (space === 'nameless' && !checkNameless) continue;
    list.push({space, type: namespace.isAbstract ? 'abstract' : 'concrete'});
  }

  const status = list.length ? 'fail' : 'pass';
  const summary = list.map(({space, type}) => `Empty ${type} namespace "${space}".`).join('\n');
  logger.log(status === 'fail' ? severity : 'info',
    `[A026] ${description}: ${status.toUpperCase()}` + (summary ? `\n${summary}` : ''),
    {auditCode: 'A026', description, status, summary, list});
}

module.exports = checkA026;
