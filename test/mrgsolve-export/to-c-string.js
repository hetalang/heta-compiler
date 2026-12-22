/* global describe, it */
const { Expression } = require('../../src/core/expression');
require('../../src/mrgsolve-export/expression');
const { expect } = require('chai');

describe('Expession exports to mrgsolve', () => {
  it('toCString() for variadic "add"', () => {
    let expected = {
      'add()': '0.0',
      'add(x)': 'x',
      'add(x, y)': 'x + y',
      'add(x, y, z)': 'x + y + z'
    };
    Object.entries(expected).forEach(([input, output]) => {
      expect(Expression.fromString(input).toCString()).to.be.equal(output);
    });
  });
  it('toCString() for variadic "multiply"', () => {
    let expected = {
      'multiply()': '1.0',
      'multiply(x)': 'x',
      'multiply(x, y)': 'x * y',
      'multiply(x, y, z)': 'x * y * z'
    };
    Object.entries(expected).forEach(([input, output]) => {
      expect(Expression.fromString(input).toCString()).to.be.equal(output);
    });
  });

  it('uses C++ arithmetic operators with the required grouping', () => {
    expect(Expression.fromString('divide(add(a, b), c)').toCString()).to.equal('(a + b) / c');
    expect(Expression.fromString('add(a, divide(b, c))').toCString()).to.equal('a + b / c');
    expect(Expression.fromString('multiply(subtract(a, b), c)').toCString()).to.equal('(a - b) * c');
    expect(Expression.fromString('divide(a, logbase(b, c))').toCString()).to.equal('a / (log(b) / log(c))');
    expect(Expression.fromString('a / logbase(b, c)').toCString()).to.equal('a / (log(b) / log(c))');
  });
  it('toCString() for "x*y"', () => {
    let expr = Expression.fromString('x*y');
    expect(expr.toCString()).to.be.equal('x * y');
  });
  it('toCString() for 1.1', () => {
    let expr = Expression.fromString(1.1);
    expect(expr.toCString()).to.be.equal('1.1');
  });
  it('toCString() for 0', () => {
    let expr = Expression.fromString(0);
    expect(expr.toCString()).to.be.equal('0.0');
  });
  it('toCString() for -1', () => {
    let expr = Expression.fromString(-1);
    expect(expr.toCString()).to.be.equal('-1.0');
  });
  it('toCString() for "x*(1+2.2)/3"', () => {
    let expr = Expression.fromString('x*(1+2.2)/3');
    expect(expr.toCString()).to.be.equal('x * (1.0 + 2.2) / 3.0');
  });
  it('toCString() for "pow(x, y) + x^y"', () => {
    let expr = Expression.fromString('pow(x, y) + x^y');
    expect(expr.toCString()).to.be.equal('pow(x, y) + pow(x, y)');
  });
  it('toCString() for "abs(-1/2)"', () => {
    let expr = Expression.fromString('abs(-1/2)');
    expect(expr.toCString()).to.be.equal('fabs(-1.0 / 2.0)');
  });
  it('toCString() for "max(1, 2, 3) + min(1, 2, 3)"', () => {
    let expr = Expression.fromString('max(1, 2, 3) + min(1, 2, 3)');
    expect(expr.toCString()).to.be.equal('std::max(1.0, 2.0, 3.0) + std::min(1.0, 2.0, 3.0)');
  });
  it('toCString() for "exp(-kel*t)"', () => {
    let expr = Expression.fromString('exp(-kel*t)');
    expect(expr.toCString()).to.be.equal('exp(-kel * TIME)');
  });
  it('toCString() for "logbase(x, b)"', () => {
    let expr = Expression.fromString('logbase(x, b)');
    expect(expr.toCString()).to.be.equal('(log(x) / log(b))');
  });
  it('toCString() for "ln(x)"', () => {
    expect(Expression.fromString('ln(x)').toCString()).to.equal('log(x)');
    expect(Expression.fromString('logbase(ln(x), b)').toCString()).to.equal('(log(log(x)) / log(b))');
  });
  it('toCString() for "factorial(x)"', () => {
    let expr = Expression.fromString('factorial(x)');
    expect(expr.toCString()).to.be.equal('tgamma(x + 1.0)');
  });
  it('toCString() for "x++y"', () => {
    let expr = Expression.fromString('x++y');
    expect(expr.toCString()).to.be.equal('x + y');
  });
});
