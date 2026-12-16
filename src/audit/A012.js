const { ajv } = require('../ajv');
const HetaLevelError = require('../heta-level-error');
const { validateOptions } = require('./utils');
const modelExpressions = require('./model-expressions');

const checks = ['division-by-zero', 'negative-square-root', 'logarithm-domain', 'invalid-power'];
const validate = ajv.compile({
  type: 'object',
  required: ['checks'],
  additionalProperties: false,
  properties: {checks: {type: 'array', minItems: 1, uniqueItems: true, items: {enum: checks}}}
});

function literalNumber(node) {
  if (node?.isParenthesisNode) return literalNumber(node.content);
  if (node?.isOperatorNode && ['unaryMinus', 'unaryPlus'].includes(node.fn)) {
    const operand = literalNumber(node.args[0]);
    if (operand !== undefined) return node.fn === 'unaryMinus' ? -operand : operand;
  }
  if (node?.isConstantNode && Number.isFinite(node.value)) return node.value;
}

function findIssue(node, functionDefStorage) {
  let operation;
  if (node.isOperatorNode) operation = node.fn;
  if (node.isFunctionNode && functionDefStorage.get(node.fn.name)?.isCore) operation = node.fn.name;
  if (!operation) return;

  const first = literalNumber(node.args[0]);
  const second = literalNumber(node.args[1]);
  if (operation === 'divide' && second === 0) return 'division-by-zero';
  if (operation === 'sqrt' && first < 0) return 'negative-square-root';
  if (['log', 'logbase', 'ln', 'log2', 'log10'].includes(operation)) {
    if (first <= 0 || (operation === 'logbase' && (second <= 0 || second === 1))) {
      return 'logarithm-domain';
    }
  }
  if (operation === 'pow' && second !== undefined &&
      ((first === 0 && second < 0) || (first < 0 && !Number.isInteger(second)))) {
    return 'invalid-power';
  }
}

function checkA012({container, logger}, {options, description, severity}) {
  const error = validateOptions(validate, options);
  if (error) {
    const {message, ...details} = error;
    throw new HetaLevelError(
      `Invalid options for check A012: ${message}`,
      {diagnosticCode: 'AUDIT_CHECK_INVALID_OPTIONS', auditCode: 'A012', ...details}
    );
  }

  const enabled = new Set(options.checks);
  const list = [];
  for (const {expression, ...location} of modelExpressions(container)) {
    expression.exprParsed.traverse((node) => {
      const check = findIssue(node, container.functionDefStorage);
      if (enabled.has(check)) {
        list.push({...location, check, expression: expression.toString(), fragment: node.toString()});
      }
    });
  }
  const status = list.length ? 'fail' : 'pass';
  const summary = list.map(({space, id, path, check, fragment}) =>
    `${[space, id, path].filter(Boolean).join(' / ')}: ${check} in "${fragment}".`
  ).join('\n');
  logger.log(status === 'fail' ? severity : 'info',
    `[A012] ${description}: ${status.toUpperCase()}` + (summary ? `\n${summary}` : ''),
    {auditCode: 'A012', description, status, summary, details: summary, list});
}

module.exports = checkA012;
