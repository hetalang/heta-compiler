const { ajv } = require('../ajv');
const HetaLevelError = require('../heta-level-error');
const { validateOptions } = require('./utils');
const modelExpressions = require('./model-expressions');

const validate = ajv.compile({
  type: 'object',
  additionalProperties: false,
  properties: {
    allowedCases: {type: 'array', uniqueItems: true, items: {enum: ['exponents', 'initialValues']}}
  }
});

function unwrap(node) {
  while (node.isParenthesisNode) node = node.content;
  return node;
}

function isNumberLiteral(node) {
  node = unwrap(node);
  if (node.isOperatorNode && ['unaryMinus', 'unaryPlus'].includes(node.fn)) {
    node = unwrap(node.args[0]);
  }
  return node.isConstantNode && typeof node.value === 'number';
}

function isNumericExponent(node) {
  if (isNumberLiteral(node)) return true;
  node = unwrap(node);
  if (node.isOperatorNode && ['unaryMinus', 'unaryPlus'].includes(node.fn)) {
    node = unwrap(node.args[0]);
  }
  return node.isOperatorNode && node.fn === 'divide' && node.args.every(isNumberLiteral);
}

function collectLiterals(node, allowExponents, literals) {
  node = unwrap(node);
  if (isNumberLiteral(node)) {
    literals.push(node.toString());
    return;
  }

  const isPower = (node.isOperatorNode && node.fn === 'pow') ||
    (node.isFunctionNode && ['pow', 'nthRoot'].includes(node.fn.name));
  const exponent = isPower && allowExponents && node.args[1];
  const skipExponent = exponent && isNumericExponent(exponent);
  node.forEach((child, path) => {
    if (skipExponent && path === 'args[1]') return;
    collectLiterals(child, allowExponents, literals);
  });
}

function checkA016({container, logger}, {options, description, severity}) {
  const error = validateOptions(validate, options);
  if (error) {
    const {message, ...details} = error;
    throw new HetaLevelError(
      `Invalid options for check A016: ${message}`,
      {diagnosticCode: 'AUDIT_CHECK_INVALID_OPTIONS', auditCode: 'A016', ...details}
    );
  }

  const allowedCases = options.allowedCases ?? [];
  const list = [];
  for (const {expression, ...location} of modelExpressions(container)) {
    const tree = expression.exprParsed;
    if (location.path === 'assignments.start_' && allowedCases.includes('initialValues') && isNumberLiteral(tree)) continue;
    const literals = [];
    collectLiterals(tree, allowedCases.includes('exponents'), literals);
    if (literals.length) list.push({...location, expression: expression.toString(), literals});
  }

  const status = list.length ? 'fail' : 'pass';
  const summary = list.map(({space, id, path, literals}) =>
    `${[space, id, path].filter(Boolean).join(' / ')}: ${literals.join(', ')}`
  ).join('\n');
  logger.log(status === 'pass' ? 'info' : severity,
    `[A016] ${description}: ${status.toUpperCase()}` + (summary ? `\n${summary}` : ''),
    {auditCode: 'A016', description, status, summary, details: summary, list});
}

module.exports = checkA016;
