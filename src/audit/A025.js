const { ajv } = require('../ajv');
const { Unit } = require('../core/unit');
const HetaLevelError = require('../heta-level-error');
const { validateOptions } = require('./utils');

const validate = ajv.compile({type: 'object', additionalProperties: false});

function checkA025({container, logger}, {options, description, severity}) {
  const error = validateOptions(validate, options);
  if (error) {
    const {message, ...details} = error;
    throw new HetaLevelError(
      `Invalid options for check A025: ${message}`,
      {diagnosticCode: 'AUDIT_CHECK_INVALID_OPTIONS', auditCode: 'A025', ...details}
    );
  }

  const definitions = [...container.unitDefStorage.values()];
  const standard = definitions.filter(({isCore}) => isCore).map((definition) => {
    const unit = Unit.fromQ([{kind: definition.id}]);
    unit[0].kindObj = definition;
    return {id: definition.id, unit};
  });
  const list = [];
  for (const {id, isCore, unitsParsed} of definitions) {
    if (isCore || !unitsParsed) continue;
    const equivalents = standard.filter(({unit}) => unitsParsed.equal(unit, true)).map(({id}) => id);
    if (equivalents.length) list.push({id, equivalents});
  }
  const status = list.length ? 'fail' : 'pass';
  const summary = list.map(({id, equivalents}) =>
    `Unit "${id}" is equivalent to built-in units ${equivalents.join(', ')}.`
  ).join('\n');
  logger.log(status === 'fail' ? severity : 'info',
    `[A025] ${description}: ${status.toUpperCase()}` + (summary ? `\n${summary}` : ''),
    {auditCode: 'A025', description, status, summary, details: summary, list});
}

module.exports = checkA025;
