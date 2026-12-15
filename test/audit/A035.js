/* global describe, it */
const { expect } = require('chai');
const isolatedConfig = require('./isolated-config');
const { Builder } = require('../../src');

function audit(source, identifiers) {
  const builder = new Builder({importModule: {source: 'model.json', type: 'json'}},
    () => JSON.stringify(source)).run();
  expect(builder.container.hetaErrors()).to.be.empty;
  builder.audit(isolatedConfig({
    id: 'audit',
    preflightChecks: {builderVersion: '*', unknownChecks: 'warn'},
    automaticChecks: {A035: {description: 'No forbidden identifiers', severity: 'error', options: {identifiers}}},
    manualChecks: {}
  }));
  return builder.container.defaultLogs.find(({opt}) => opt?.auditCode === 'A035');
}

describe('A035 forbidden identifiers', () => {
  it('reports exact matches among model definitions and function arguments', () => {
    const event = audit([
      {action: 'setNS', space: 'dummy'},
      {id: 'temp', class: 'Const', space: 'dummy', num: 1},
      {id: 'Temp', class: 'Const', space: 'dummy', num: 1},
      {id: 'tempRate', class: 'Const', space: 'dummy', num: 1},
      {id: 'test', action: 'defineUnit', units: 'second'},
      {id: 'xxx', action: 'defineFunction', arguments: ['temp'], math: 'temp'},
      {id: 'dummy', action: 'setScenario', model: 'dummy', tspan: [0, 1]}
    ], ['temp', 'test', 'dummy', 'xxx', 'sin', 'second']);
    expect(event.level).to.equal('error');
    expect(event.opt.status).to.equal('fail');
    expect(event.opt.list).to.deep.equal([
      {id: 'dummy', kind: 'namespace'},
      {id: 'temp', kind: 'component', space: 'dummy'},
      {id: 'test', kind: 'unit'},
      {id: 'xxx', kind: 'function'},
      {id: 'temp', kind: 'function argument', functionId: 'xxx'},
      {id: 'dummy', kind: 'scenario'}
    ]);
  });

  it('passes when only built-in identifiers match the list', () => {
    const event = audit([], ['sin', 'second']);
    expect(event.level).to.equal('info');
    expect(event.opt.status).to.equal('pass');
  });
});
