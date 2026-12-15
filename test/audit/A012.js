/* global describe, it */
const { expect } = require('chai');
const isolatedConfig = require('./isolated-config');
const { Builder } = require('../../src');

function audit(checks) {
  const source = [
    {id: 'p', class: 'Const', num: 1},
    {id: 'divide', class: 'Record', assignments: {start_: 'p / (-0)'}},
    {id: 'power', class: 'Record', assignments: {start_: '0 ^ -2 + pow(-2, 0.5)'}},
    {id: 'variable', class: 'Record', assignments: {start_: 'p / (p - 1) + sqrt(-p) + p^0.5 + (-2)^3'}},
    {id: 'stop', class: 'StopSwitcher', trigger: 'p > sqrt(-2)'},
    {id: 'badLog', action: 'defineFunction', arguments: ['x'], math: 'log(0) + logbase(x, 1)'}
  ];
  const builder = new Builder({options: {unitsCheck: false}, importModule: {source: 'model.json', type: 'json'}},
    () => JSON.stringify(source)).run();
  expect(builder.container.hetaErrors()).to.be.empty;
  builder.audit(isolatedConfig({
    id: 'audit',
    preflightChecks: {builderVersion: '*', unknownChecks: 'warn'},
    automaticChecks: {A012: {description: 'No explicit domain errors', severity: 'warn', options: {checks}}},
    manualChecks: {}
  }));
  return builder.container.defaultLogs.find(({opt}) => opt?.auditCode === 'A012');
}

describe('A012 explicit expression domain errors', () => {
  it('finds literal violations in assignments, triggers and function bodies', () => {
    const event = audit(['division-by-zero', 'negative-square-root', 'logarithm-domain', 'invalid-power']);
    expect(event.level).to.equal('warn');
    expect(event.opt.status).to.equal('fail');
    expect(event.opt.list.map(({id, path, check}) => [id, path, check])).to.deep.equal([
      ['divide', 'assignments.start_', 'division-by-zero'],
      ['power', 'assignments.start_', 'invalid-power'],
      ['power', 'assignments.start_', 'invalid-power'],
      ['stop', 'trigger', 'negative-square-root'],
      ['badLog', 'math', 'logarithm-domain'],
      ['badLog', 'math', 'logarithm-domain']
    ]);
  });

  it('only reports configured checks', () => {
    expect(audit(['negative-square-root']).opt.list.map(({id}) => id)).to.deep.equal(['stop']);
    expect(() => audit(['unknown'])).to.throw('options.checks[0]');
  });
});
