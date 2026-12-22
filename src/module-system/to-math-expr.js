
/*
  Transformation of json formatted <math> element to expression string.
  
  useParentheses = true is used when operators may require explicit parentheses (...)
*/

const HetaLevelError = require('../heta-level-error');

function validateMathStructure(element) {
  if (!element || typeof element !== 'object') return;
  const name = element.name;
  if (['math', 'apply', 'piecewise', 'ci', 'cn'].includes(name) && !element.elements) {
    throw new HetaLevelError(
      `MathML <${name}> element has no content.`,
      {diagnosticCode: 'INVALID_SBML_EXPRESSION', element: name, reason: 'empty'}
    );
  }
  if ((name === 'math' || name === 'apply') && !element.elements[0]) {
    throw new HetaLevelError(
      `MathML <${name}> element has no content.`,
      {diagnosticCode: 'INVALID_SBML_EXPRESSION', element: name, reason: 'empty'}
    );
  }
  if (name === 'apply') {
    const operator = element.elements[0].name;
    const binary = ['gt', 'geq', 'eq', 'lt', 'leq', 'neq', 'minus'];
    const unary = ['not', 'arcsin', 'arccos', 'arctan', 'arccot', 'arccsc', 'arcsec', 'arcsinh', 'arccosh', 'arctanh', 'arccoth', 'arcsech', 'arccsch'];
    const count = operator === 'minus' && element.elements.length === 2 ? 1 : binary.includes(operator) ? 2 : unary.includes(operator) ? 1 : 0;
    if (element.elements.length <= count) {
      throw new HetaLevelError(
        `MathML operator <${operator}> requires at least ${count} operand(s).`,
        {diagnosticCode: 'INVALID_SBML_EXPRESSION', element: 'apply', operator, reason: 'missing_operands', requiredOperands: count, providedOperands: element.elements.length - 1}
      );
    }
    if (operator === 'root' || operator === 'log') {
      const qualifier = element.elements.find((child) => child.name === (operator === 'root' ? 'degree' : 'logbase'));
      if (qualifier && !qualifier.elements) {
        throw new HetaLevelError(
          `MathML <${qualifier.name}> element for <${operator}> has no content.`,
          {diagnosticCode: 'INVALID_SBML_EXPRESSION', element: qualifier.name, operator, reason: 'empty'}
        );
      }
      if (qualifier && !qualifier.elements[0]) {
        throw new HetaLevelError(
          `MathML <${qualifier.name}> element for <${operator}> has no content.`,
          {diagnosticCode: 'INVALID_SBML_EXPRESSION', element: qualifier.name, operator, reason: 'empty'}
        );
      }
    }
  }
  if (name === 'piecewise') {
    for (const child of element.elements.filter((item) => item.name === 'piece' || item.name === 'otherwise')) {
      if (!child.elements) {
        throw new HetaLevelError(
          `MathML <${child.name}> element has no content.`,
          {diagnosticCode: 'INVALID_SBML_EXPRESSION', element: child.name, reason: 'empty'}
        );
      }
      if (!child.elements[0] || (child.name === 'piece' && !child.elements[1])) {
        throw new HetaLevelError(
          `MathML <${child.name}> element is missing ${child.name === 'piece' ? 'a value or condition' : 'a value'}.`,
          {diagnosticCode: 'INVALID_SBML_EXPRESSION', element: child.name, reason: 'missing_content'}
        );
      }
    }
  }
}

function _toMathExpr(element, useParentheses = false) {
  validateMathStructure(element);
  if (element.name === 'math') {
    return _toMathExpr(element.elements[0]);
  } else if(element.name === 'apply' && element.elements[0].name === 'gt') {
    let one = _toMathExpr(element.elements[1], true);
    let two = _toMathExpr(element.elements[2], true);
    return `${one} > ${two}`;
  } else if(element.name === 'apply' && element.elements[0].name === 'geq') {
    let one = _toMathExpr(element.elements[1], true);
    let two = _toMathExpr(element.elements[2], true);
    return `${one} >= ${two}`;
  } else if(element.name === 'apply' && element.elements[0].name === 'eq') {
    let one = _toMathExpr(element.elements[1], true);
    let two = _toMathExpr(element.elements[2], true);
    return `${one} == ${two}`;
  } else if(element.name === 'apply' && element.elements[0].name === 'lt') {
    let one = _toMathExpr(element.elements[1], true);
    let two = _toMathExpr(element.elements[2], true);
    return `${one} < ${two}`;
  } else if(element.name === 'apply' && element.elements[0].name === 'leq') {
    let one = _toMathExpr(element.elements[1], true);
    let two = _toMathExpr(element.elements[2], true);
    return `${one} <= ${two}`;
  } else if(element.name === 'apply' && element.elements[0].name === 'neq') {
    let one = _toMathExpr(element.elements[1], true);
    let two = _toMathExpr(element.elements[2], true);
    return `${one} != ${two}`;
  } else if(element.name === 'apply' && element.elements[0].name === 'and') {
    let args = element.elements.slice(1);
    if (args.length === 0) return 'true';
    if (args.length === 1) return _toMathExpr(args[0]);
    return args.map((x) => _toMathExpr(x, true)).join(' and ');
  } else if(element.name === 'apply' && element.elements[0].name === 'or') {
    let args = element.elements.slice(1);
    if (args.length === 0) return 'false';
    if (args.length === 1) return _toMathExpr(args[0]);
    return args.map((x) => _toMathExpr(x, true)).join(' or ');
  } else if(element.name === 'apply' && element.elements[0].name === 'xor') {
    let args = element.elements.slice(1);
    if (args.length === 0) return 'false';
    if (args.length === 1) return _toMathExpr(args[0]);
    return args.map((x) => _toMathExpr(x, true)).join(' xor ');
  } else if(element.name === 'apply' && element.elements[0].name === 'not') {
    let one = _toMathExpr(element.elements[1], true);
    return `not ${one}`;
  } else if(element.name === 'apply' && element.elements[0].name === 'times') {
    // A * B * C, <times>
    let args = element.elements.slice(1); // without first element
    if (args.length <= 1) {
      return `multiply(${args.map((x) => _toMathExpr(x)).join(', ')})`;
    }
    let expr = args
      .map((x) => _toMathExpr(x, true)).join(' * '); 
    return useParentheses ? `(${expr})` : expr;
  } else if(element.name === 'apply' && element.elements[0].name === 'divide') {
    // A / B, <divide> for two arguments
    let args = element.elements.slice(1)
      .map((x) => _toMathExpr(x, true));
    return args[0] + ' / ' + args[1]; 
  } else if(element.name === 'apply' && element.elements[0].name === 'minus' && element.elements.length === 2) {
    // -A, <minus> for one argument
    let arg1 = element.elements[1];
    let expr = '-' + _toMathExpr(arg1, true);
    return `(${expr})`; // () cannot be skipped in 2d, 3d,... place of sum
  } else if(element.name === 'apply' && element.elements[0].name === 'minus') {
    // A - B, <minus> for two argumets
    let arg0 = _toMathExpr(element.elements[1], false); // skip ()
    let arg1 = _toMathExpr(element.elements[2], true);
    let expr = arg0 + ' - ' + arg1;
    return useParentheses ? `(${expr})` : expr;
  } else if(element.name === 'apply' && element.elements[0].name === 'plus') {
    // A + B + C, <plus>
    let args = element.elements.slice(1);
    if (args.length <= 1) {
      return `add(${args.map((x) => _toMathExpr(x)).join(', ')})`;
    }
    let expr = args
      .map((x) => _toMathExpr(x, false)).join(' + '); // skip ()
    return useParentheses ? `(${expr})` : expr;
  } else if(element.name === 'apply' && element.elements[0].name === 'power') {
    let expr = element.elements.slice(1)
      .map((x) => _toMathExpr(x)).join(', '); // skip ()
    return `pow(${expr})`;
  } else if(element.name === 'apply' && element.elements[0].name === 'ceiling') {
    let args = element.elements.slice(1)
      .map((x) => _toMathExpr(x)); // skip ()
    return `ceil(${args[0]})`;
  } else if(element.name === 'apply' && element.elements[0].name === 'root') {
    let degree = element.elements
      .find(y => y.name === 'degree');
    let args = element.elements.slice(1)
      .filter((x) => x.name !== 'degree')
      .map((x) => _toMathExpr(x)); // skip ()
    if (degree) {
      let n_element = degree.elements[0];
      let n = _toMathExpr(n_element, true);
      return `pow(${args[0]}, 1.0/${n})`;
    } else {
      return `sqrt(${args[0]})`;
    }
  } else if(element.name === 'apply' && element.elements[0].name === 'ln') {
    let expr = element.elements.slice(1)
      .map((x) => _toMathExpr(x));  // skip ()
    return `ln(${expr[0]})`;
  } else if(element.name === 'apply' && element.elements[0].name === 'log') {
    let logbase = element.elements
      .find(y => y.name === 'logbase');
    let expr = element.elements.slice(1)
      .filter((x) => x.name !== 'logbase')
      .map((x) => _toMathExpr(x)); // skip ()
    if (logbase === undefined) {
      return `log10(${expr[0]})`;
    } else if (logbase.elements[0]?.elements[0]?.text === '2') {
      return `log2(${expr[0]})`;
    } else {
      let base = _toMathExpr(logbase.elements[0]); // skip ()
      return `logbase(${expr[0]}, ${base})`;
    }
  // === trigonometry ===
  } else if (element.name === 'apply' && element.elements[0].name === 'arcsin') {
    let arg = _toMathExpr(element.elements[1]);
    return `asin(${arg})`;
  } else if (element.name === 'apply' && element.elements[0].name === 'arccos') {
    let arg = _toMathExpr(element.elements[1]);
    return `acos(${arg})`;
  } else if (element.name === 'apply' && element.elements[0].name === 'arctan') {
    let arg = _toMathExpr(element.elements[1]);
    return `atan(${arg})`;
  } else if (element.name === 'apply' && element.elements[0].name === 'arccot') {
    let arg = _toMathExpr(element.elements[1]);
    return `acot(${arg})`;
  } else if (element.name === 'apply' && element.elements[0].name === 'arccsc') {
    let arg = _toMathExpr(element.elements[1]);
    return `acsc(${arg})`;
  } else if (element.name === 'apply' && element.elements[0].name === 'arcsec') {
    let arg = _toMathExpr(element.elements[1]);
    return `asec(${arg})`;
  // inverse hyperbolic functions
  } else if (element.name === 'apply' && element.elements[0].name === 'arcsinh') {
    let arg = _toMathExpr(element.elements[1]);
    return `asinh(${arg})`;
  } else if (element.name === 'apply' && element.elements[0].name === 'arccosh') {
    let arg = _toMathExpr(element.elements[1]);
    return `acosh(${arg})`;
  } else if (element.name === 'apply' && element.elements[0].name === 'arctanh') {
    let arg = _toMathExpr(element.elements[1]);
    return `atanh(${arg})`;
  } else if (element.name === 'apply' && element.elements[0].name === 'arccoth') {
    let arg = _toMathExpr(element.elements[1]);
    return `acoth(${arg})`;
  } else if (element.name === 'apply' && element.elements[0].name === 'arcsech') {
    let arg = _toMathExpr(element.elements[1]);
    return `asech(${arg})`;
  } else if (element.name === 'apply' && element.elements[0].name === 'arccsch') {
    let arg = _toMathExpr(element.elements[1]);
    return `acsch(${arg})`;
  } else if (element.name === 'piecewise') { // return ternary if possible, or piecewise
    let args = [];
    // iterate through pieces
    element.elements
      .filter((x) => x.name === 'piece')
      .forEach((x) => {
        args.push(_toMathExpr(x.elements[0], false));
        args.push(_toMathExpr(x.elements[1], false));
      });
    let otherwise = element.elements
      .filter((x) => x.name === 'otherwise');
    if (otherwise.length > 0) {
      let otherwiseExpr = _toMathExpr(otherwise[0].elements[0], false);
      // in case of one piece and one otherwise
      if (args.length === 2) {
        return `(${args[1]} ? ${args[0]} : ${otherwiseExpr})`; // BRAKE
      }
      // all other cases
      args.push(otherwiseExpr);
    }

    return `piecewise(${args.join(', ')})`;
  } else if (element.name === 'apply' && (element.elements[0].name === 'ci' || element.elements[0].name === 'csymbol')) { // some user defined functions
    let funcName = _toMathExpr(element.elements[0]); // first.elements[0]?.text;
    let args = element.elements.slice(1)
      .map((x) => _toMathExpr(x)).join(', '); // skip ()
    return `${funcName}(${args})`;
  } else if (element.name === 'apply') { // all other internal mathml functions
    let args = element.elements.slice(1)
      .map((x) => _toMathExpr(x)).join(', ');
    return `${element.elements[0].name}(${args})`;
  } else if (element.name === 'ci') {
    return element.elements[0]?.text;
  } else if (element.name === 'csymbol' && element.attributes?.definitionURL === 'http://www.sbml.org/sbml/symbols/time') {
    return 't';
  } else if (element.name === 'csymbol' && element.attributes?.definitionURL === 'http://www.sbml.org/sbml/symbols/delay') {
    // return 'delay';
    throw new HetaLevelError(
      'The SBML MathML delay symbol is not supported.',
      {diagnosticCode: 'UNSUPPORTED_SBML_DELAY_SYMBOL', element: 'csymbol', definitionURL: element.attributes.definitionURL}
    );
  } else if (element.name === 'csymbol' && element.attributes?.definitionURL === 'http://www.sbml.org/sbml/symbols/avogadro') {
    return '6.02214076e23';
  } else if (element.name === 'csymbol') {
    throw new HetaLevelError(
      `SBML MathML csymbol with definitionURL "${element.attributes?.definitionURL}" is not supported.`,
      {diagnosticCode: 'UNSUPPORTED_SBML_CSYMBOL', element: 'csymbol', definitionURL: element.attributes?.definitionURL}
    );
  } else if (element.name === 'cn' && element.attributes?.type === 'rational' && element.elements[1]?.name === 'sep') { // rational numbers: 1/1000
    let numerator = element.elements[0]?.text;
    let denominator = element.elements[2]?.text;
    let sign = (numerator >= 0 && denominator > 0) || (numerator <= 0 && denominator < 0)
      ? ''
      : '-';
    return `(${sign}${Math.abs(numerator)}/${Math.abs(denominator)})`;
  } else if (element.name === 'cn' && element.attributes?.type === 'e-notation' && element.elements[1]?.name === 'sep') { // rational numbers: 1.1*10^-3
    let mantissa = element.elements[0]?.text?.trim();
    let power = element.elements[2]?.text?.trim();
    return `(${mantissa}e${power})`;
  } else if (element.name === 'cn' && element.elements[0]?.text < 0) { // negative number requires (-2)
    return `(${element.elements[0]?.text})`;
  } else if (element.name === 'cn') { // regular positive numbers
    return element.elements[0]?.text;
  } else if (element.name === 'true') {
    return 'true';
  } else if (element.name === 'false') {
    return 'false';
  } else if (element.name === 'exponentiale') {
    return 'exponentiale';
  } else if (element.name === 'pi') {
    return 'pi';
  } else if (element.name === 'infinity') {
    return 'Infinity';
  } else if (element.name === 'notanumber') {
    return 'NaN';
  } else {
    throw new HetaLevelError(
      `Unsupported or invalid MathML element <${element.name}>.`,
      {diagnosticCode: 'INVALID_SBML_EXPRESSION', element: element.name, reason: 'unsupported_element'}
    );
  }
}

// same as _toMathExpr but converts boolean operations to numeric
// which are sutable for CSwitcher triggers
// a > b -> a - b
// a < b -> b - a
// a == b -> throws
// a != b -> throws
// not(a>b) -> b - a
// a>b and c>d -> min(a - b, c - d)
// a>b or c>d -> max(a - b, c - d)
function _toNumericExpr(element, useParentheses = false) {
  validateMathStructure(element);
  //console.log(element);
  // transform all boolean, other expressions are the same
  if (element.name === 'math') {
    return _toNumericExpr(element.elements[0]);
  }
  if (element.name === 'apply' && ['gt', 'geq'].includes(element.elements[0].name)) {
    let one = _toMathExpr(element.elements[1], true);
    let two = _toMathExpr(element.elements[2], true);
    return `${one} - ${two}`;
  }
  if (element.name === 'apply' && (element.elements[0].name === 'lt' || element.elements[0].name === 'leq')) {
    let one = _toMathExpr(element.elements[1], true);
    let two = _toMathExpr(element.elements[2], true);
    return `${two} - ${one}`;
  }
  if (element.name === 'apply' && element.elements[0].name === 'neq') {
    throw new HetaLevelError(
      'An SBML inequality trigger cannot be converted to a continuous event trigger.',
      {diagnosticCode: 'UNSUPPORTED_SBML_EQUALITY_TRIGGER', operator: 'neq'}
    );
  }
  if (element.name === 'apply' && element.elements[0].name === 'eq') {
    throw new HetaLevelError(
      'An SBML equality trigger cannot be converted to a continuous event trigger.',
      {diagnosticCode: 'UNSUPPORTED_SBML_EQUALITY_TRIGGER', operator: 'eq'}
    );
  }
  if (element.name === 'apply' && element.elements[0].name === 'and') {
    let args = element.elements.slice(1)
      .map((x) => _toNumericExpr(x)).join(', ');
    return `min(${args})`;
  }
  if (element.name === 'apply' && element.elements[0].name === 'or') {
    let args = element.elements.slice(1)
      .map((x) => _toNumericExpr(x)).join(', ');
    return `max(${args})`;
  }
  if (element.name === 'apply' && element.elements[0].name === 'not') {
    let one = _toNumericExpr(element.elements[1], true);
    return `-(${one})`;
  }
  
  // all other cases
  return _toMathExpr(element);
}

module.exports = { _toMathExpr, _toNumericExpr };
