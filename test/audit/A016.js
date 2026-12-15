/* global describe, it */
const { expect } = require('chai');
const isolatedConfig = require('./isolated-config');
const { Builder } = require('../../src');

function audit(allowedCases) {
  const source = [
    {id: 'k2', class: 'Const', num: 10},
    {id: 'S', class: 'Record', assignments: {start_: '-1', ode_: '2 * k2^3'}},
    {id: 'P', class: 'Record', assignments: {start_: '2 * k2'}},
    {id: 'stop', class: 'StopSwitcher', trigger: 'S > 0'},
    {id: 'f', action: 'defineFunction', arguments: ['x', 'n'], math: 'x^(1/2) + pow(x, -2) + nthRoot(x, 3) + x^(n + 1)'}
  ];
  const builder = new Builder({importModule: {source: 'model.json', type: 'json'}},
    () => JSON.stringify(source)).run();
  builder.audit(isolatedConfig({
    id: 'audit',
    preflightChecks: {builderVersion: '*', unknownChecks: 'warn'},
    automaticChecks: {A016: {description: 'Numeric literals', severity: 'warn', options: {allowedCases}}},
    manualChecks: {}
  }));
  return builder.container.defaultLogs.find(({opt}) => opt?.auditCode === 'A016');
}

describe('A016 numeric literals', () => {
  it('only exempts standalone initial values and numeric exponents when configured', () => {
    const event = audit(['exponents', 'initialValues']);
    expect(event.level).to.equal('warn');
    expect(event.opt.status).to.equal('fail');
    expect(event.opt.list.map(({id, path, literals}) => [id, path, literals])).to.deep.equal([
      ['S', 'assignments.ode_', ['2']],
      ['P', 'assignments.start_', ['2']],
      ['stop', 'trigger', ['0']],
      ['f', 'math', ['1']]
    ]);
  });

  it('reports signed initial values and exponents without the exceptions', () => {
    const event = audit([]);
    expect(event.opt.list.map(({id, path, literals}) => [id, path, literals])).to.deep.include.members([
      ['S', 'assignments.start_', ['-1']],
      ['S', 'assignments.ode_', ['2', '3']]
    ]);
  });
});
