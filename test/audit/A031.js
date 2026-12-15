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
    automaticChecks: {A031: {description: 'No unused records', severity: 'warn', options: {}}},
    manualChecks: {}
  }));
  return builder.container.defaultLogs.find(({opt}) => opt?.auditCode === 'A031');
}

describe('A031 unused records', () => {
  it('counts expressions, triggers, outputs, observables and reaction participation', () => {
    const event = audit([
      {id: 'cell', class: 'Compartment', assignments: {start_: 1}},
      ...['A', 'B', 'M'].map((id) => ({id, class: 'Species', compartment: 'cell', assignments: {start_: 1}})),
      {id: 'reaction', class: 'Reaction', actors: 'A => B', modifiers: ['M'], assignments: {ode_: 'rate'}},
      ...['rate', 'threshold', 'observable', 'unused'].map((id) => ({id, class: 'Record', assignments: {start_: 1}})),
      {id: 'out', class: 'Record', output: true, assignments: {start_: 1}},
      {id: 'stop', class: 'StopSwitcher', trigger: 'B > threshold'},
      {id: 'sc', action: 'setScenario', model: 'nameless', tspan: [0, 1], observables: ['observable']}
    ]);
    expect(event.level).to.equal('warn');
    expect(event.opt.list).to.deep.equal([{space: 'nameless', id: 'unused'}]);
  });

  it('ignores self-references and abstract namespaces', () => {
    const event = audit([
      {action: 'setNS', space: 'template', type: 'abstract'},
      {id: 'example', space: 'template', class: 'Record', assignments: {start_: 1}},
      {id: 'tick', class: 'TimeSwitcher', start: 1},
      {id: 'isolated', class: 'Record', assignments: {start_: 1, tick: 'isolated + 1'}}
    ]);
    expect(event.opt.status).to.equal('fail');
    expect(event.opt.list).to.deep.equal([{space: 'nameless', id: 'isolated'}]);
  });
});
