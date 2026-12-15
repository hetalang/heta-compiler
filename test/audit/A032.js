/* global describe, it */
const { expect } = require('chai');
const isolatedConfig = require('./isolated-config');
const { Builder } = require('../../src');

function audit(source) {
  const builder = new Builder({importModule: {source: 'model.json', type: 'json'}},
    () => JSON.stringify(source)).run();
  expect(builder.container.hetaErrors(), JSON.stringify(builder.container.hetaErrors())).to.be.empty;
  builder.audit(isolatedConfig({
    id: 'audit',
    preflightChecks: {builderVersion: '*', unknownChecks: 'warn'},
    automaticChecks: {A032: {description: 'Switchers used in assignments', severity: 'warn', options: {}}},
    manualChecks: {}
  }));
  return builder.container.defaultLogs.find(({opt}) => opt?.auditCode === 'A032');
}

describe('A032 switchers used in assignments', () => {
  it('only counts assignment scopes in the same concrete namespace', () => {
    const event = audit([
      {action: 'setNS', space: 'other'},
      {action: 'setNS', space: 'template', type: 'abstract'},
      {id: 'tick', class: 'TimeSwitcher', start: 1},
      {id: 'tick', class: 'TimeSwitcher', space: 'other', start: 1},
      {id: 'tick', class: 'TimeSwitcher', space: 'template', start: 1},
      {id: 'state', class: 'Record', assignments: {start_: 0, tick: 1}},
      {id: 'start_', class: 'TimeSwitcher', start: 1},
      {id: 'saveOnly', class: 'TimeSwitcher', start: 1},
      {id: 'sc', action: 'setScenario', model: 'nameless', tspan: [0, 1],
        events_active: {saveOnly: true}, events_save: {saveOnly: [true, false]}},
      {id: 'stop', class: 'StopSwitcher', trigger: 'state > 2'}
    ]);
    expect(event.level).to.equal('warn');
    expect(event.opt.status).to.equal('fail');
    expect(event.opt.list).to.deep.equal([
      {space: 'nameless', id: 'start_'},
      {space: 'nameless', id: 'saveOnly'},
      {space: 'other', id: 'tick'}
    ]);
  });

  it('passes when the only switcher without assignments is a StopSwitcher', () => {
    const event = audit([
      {id: 'state', class: 'Record', assignments: {start_: 0}},
      {id: 'stop', class: 'StopSwitcher', trigger: 'state > 2'}
    ]);
    expect(event.level).to.equal('info');
    expect(event.opt.status).to.equal('pass');
  });
});
