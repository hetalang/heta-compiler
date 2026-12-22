/* global describe, it */
const { Expression } = require('../../src/core/expression');
const { Builder } = require('../../src');
require('../../src/matlab-export/expression');
const { expect } = require('chai');

describe('Expession exports', () => {

  it('toMatlabString() for variadic "add"', () => {
    let expected = {
      'add()': '0',
      'add(x)': 'x',
      'add(x, y)': 'plus(x, y)',
      'add(x, y, z)': 'plus(plus(x, y), z)'
    };
    Object.entries(expected).forEach(([input, output]) => {
      expect(Expression.fromString(input).toMatlabString()).to.be.equal(output);
    });
  });
  it('toMatlabString() for variadic "multiply"', () => {
    let expected = {
      'multiply()': '1',
      'multiply(x)': 'x',
      'multiply(x, y)': 'times(x, y)',
      'multiply(x, y, z)': 'times(times(x, y), z)'
    };
    Object.entries(expected).forEach(([input, output]) => {
      expect(Expression.fromString(input).toMatlabString()).to.be.equal(output);
    });
  });

  it('uses MATLAB arithmetic functions for nested Heta functions', () => {
    expect(Expression.fromString('divide(add(a, b), c)').toMatlabString()).to.equal('rdivide(plus(a, b), c)');
    expect(Expression.fromString('multiply(subtract(a, b), c)').toMatlabString()).to.equal('times(minus(a, b), c)');
  });

  it('preserves grouping for variadic and nested MATLAB arithmetic', () => {
    const cases = {
      '2 * add(a, b - c, d)': '2 * plus(plus(a, b - c), d)',
      'add(a, add(b, c), divide(d, e))': 'plus(plus(a, plus(b, c)), rdivide(d, e))',
      'multiply(a, add(b, c), multiply(d, e))': 'times(times(a, plus(b, c)), times(d, e))',
      'multiply(a, b, c, d)': 'times(times(times(a, b), c), d)',
      'add(a, b, c, d)': 'plus(plus(plus(a, b), c), d)'
    };
    for (const [expression, output] of Object.entries(cases)) {
      expect(Expression.fromString(expression).toMatlabString()).to.equal(output);
    }
  });

  it('preserves grouping in generated SimBiology rules', () => {
    const source = [
      'a @Const { num: 1 };',
      'b @Const { num: 2 };',
      'c @Const { num: 3 };',
      'x @Record := 2 * add(a, b - c, c);',
      'y @Record := multiply(a, b + c, c);'
    ].join('\n');
    const builder = new Builder({export: [{format: 'Simbio'}]}, () => source, () => {}).run();
    expect(builder.logger.hasErrors).to.equal(false);
    const result = builder.exportArray[0].makeText()[0].content;
    expect(result).to.include('x = 2 * plus(plus(a, b - c), c)');
    expect(result).to.include('y = times(times(a, b + c), c)');
  });

  it('toMatlabString() for "pow(x, y)"', () => {
    let expr = Expression.fromString('pow(x, y)');
    expect(expr.toMatlabString()).to.be.equal('power(x, y)');
  });
  it('toMatlabString() for "max(1, 2, 3)"', () => {
    let expr = Expression.fromString('max(1, 2, 3)');
    expect(expr.toMatlabString()).to.be.equal('max([1, 2, 3])');
  });
  it('toMatlabString() for "min(1, 2, 3)"', () => {
    let expr = Expression.fromString('min(1, 2, 3)');
    expect(expr.toMatlabString()).to.be.equal('min([1, 2, 3])');
  });
  it('toMatlabString() for "log(x)"', () => {
    let expr = Expression.fromString('log(x)');
    expect(expr.toMatlabString()).to.be.equal('log(x)');
  });
  it('toMatlabString() for "log(b, x)"', () => {
    let expr = Expression.fromString('logbase(x, b)');
    expect(expr.toMatlabString()).to.be.equal('(log(x)/log(b))');
  });
  it('toMatlabString() for "log10(x)"', () => {
    let expr = Expression.fromString('log10(x)');
    expect(expr.toMatlabString()).to.be.equal('log10(x)');
  });
  it('toMatlabString() for "log2(x)"', () => {
    let expr = Expression.fromString('log2(x)');
    expect(expr.toMatlabString()).to.be.equal('(log(x)/log(2))');
  });
  it('toMatlabString() for "exp(-kel*t)"', () => {
    let expr = Expression.fromString('exp(-kel*t)');
    expect(expr.toMatlabString()).to.be.equal('exp(-kel * time)');
  });
  it('toMatlabString() for "ln(x)"', () => {
    let expr = Expression.fromString('ln(x)');
    expect(expr.toMatlabString()).to.be.equal('log(x)');
  });
  it('toMatlabString() for "x ^ y ^ z"', () => {
    let expr = Expression.fromString('x ^ y ^ z');
    expect(expr.toMatlabString()).to.be.equal('(x ^ (y ^ z))');
  });
  it('toMatlabString() for "x ^ y * z"', () => {
    let expr = Expression.fromString('x ^ y * z');
    expect(expr.toMatlabString()).to.be.equal('(x ^ y) * z');
  });
  it('toMatlabString() for "z * x ^ y"', () => {
    let expr = Expression.fromString('z * x ^ y');
    expect(expr.toMatlabString()).to.be.equal('z * (x ^ y)');
  });
  it('toMatlabString() for "x++y"', () => {
    let expr = Expression.fromString('x++y');
    expect(expr.toMatlabString()).to.be.equal('x + y');
  });
});
