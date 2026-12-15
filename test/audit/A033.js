/* global describe, it */
const { expect } = require('chai');
const isolatedConfig = require('./isolated-config');
const { Builder } = require('../../src');

function audit(source) {
  const builder = new Builder({importModule: {source: 'model.json', type: 'json'}},
    () => JSON.stringify(source)).run();
  expect(builder.container.hetaErrors()).to.be.empty;
  builder.audit(isolatedConfig({
    id: 'audit',
    preflightChecks: {builderVersion: '*', unknownChecks: 'warn'},
    automaticChecks: {A033: {description: 'Assignment scopes reference switchers', severity: 'error', options: {}}},
    manualChecks: {}
  }));
  return builder.container.defaultLogs.find(({opt}) => opt?.auditCode === 'A033');
}

describe('A033 assignment scopes reference switchers', () => {
  it('reports absent and wrong-class targets in the record namespace', () => {
    const event = audit([
      {action: 'setNS', space: 'other'},
      {id: 'missing', space: 'other', class: 'TimeSwitcher', start: 1},
      {id: 'wrong', class: 'Const', num: 1},
      {id: 'state', class: 'Record', assignments: {start_: 0, missing: 1, wrong: 2}}
    ]);
    expect(event.level).to.equal('error');
    expect(event.opt.status).to.equal('fail');
    expect(event.opt.list.map(({space, id, path, diagnosticCode}) => [space, id, path, diagnosticCode])).to.deep.equal([
      ['nameless', 'state', 'assignments.missing', 'MISSING_ASSIGNMENT_SWITCHER'],
      ['nameless', 'state', 'assignments.wrong', 'INVALID_ASSIGNMENT_SWITCHER_CLASS']
    ]);
  });

  it('accepts a declared switcher and the built-in assignment scopes', () => {
    const event = audit([
      {id: 'tick', class: 'TimeSwitcher', start: 1},
      {id: 'state', class: 'Record', assignments: {start_: 0, tick: 1}},
      {id: 'rate', class: 'Record', assignments: {ode_: 2}}
    ]);
    expect(event.level).to.equal('info');
    expect(event.opt.status).to.equal('pass');
  });
});
