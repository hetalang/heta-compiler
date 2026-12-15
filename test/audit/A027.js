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
    automaticChecks: {A027: {description: 'No unused constants', severity: 'warn', options: {}}},
    manualChecks: {}
  }));
  return builder.container.defaultLogs.find(({opt}) => opt?.auditCode === 'A027');
}

describe('A027 unused constants', () => {
  it('counts references from assignments, triggers, switcher settings and scenario parameters', () => {
    const event = audit([
      {action: 'setNS', space: 'other'},
      ...['formula', 'threshold', 'startAt', 'scenarioOnly', 'unused'].map((id) => ({id, class: 'Const', num: 1})),
      {id: 'formula', class: 'Const', num: 1, space: 'other'},
      {id: 'state', class: 'Record', assignments: {start_: 'formula'}},
      {id: 'stop', class: 'StopSwitcher', trigger: 'state > threshold'},
      {id: 'schedule', class: 'TimeSwitcher', start: 'startAt'},
      {id: 'experiment', action: 'setScenario', model: 'nameless', tspan: [0, 1], parameters: {scenarioOnly: 2}}
    ]);
    expect(event.level).to.equal('warn');
    expect(event.opt.status).to.equal('fail');
    expect(event.opt.list).to.deep.equal([{space: 'nameless', id: 'unused'}, {space: 'other', id: 'formula'}]);
  });

  it('passes when all constants are used', () => {
    const event = audit([
      {id: 'initial', class: 'Const', num: 1},
      {id: 'state', class: 'Record', assignments: {start_: 'initial'}}
    ]);
    expect(event.level).to.equal('info');
    expect(event.opt.status).to.equal('pass');
  });
});
