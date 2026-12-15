/* global describe, it */
const { expect } = require('chai');
const isolatedConfig = require('./isolated-config');
const { Builder } = require('../../src');

function audit(entries, definitions = [], options = {}) {
  const spaces = [...new Set(entries.map(([space]) => space))];
  const source = [
    ...spaces.map((space) => ({action: 'setNS', space})),
    ...entries.map(([space, id]) => ({space, id, class: 'Const', num: 1})),
    ...definitions
  ];
  const builder = new Builder({importModule: {source: 'model.json', type: 'json'}},
    () => JSON.stringify(source)).run();
  expect(builder.container.hetaErrors()).to.be.empty;
  builder.audit(isolatedConfig({
    id: 'audit',
    preflightChecks: {builderVersion: '*', unknownChecks: 'warn'},
    automaticChecks: {A023: {description: 'Unique component identifiers', severity: 'warn', options}},
    manualChecks: {}
  }));
  return builder.container.defaultLogs.find(({opt}) => opt?.auditCode === 'A023');
}

describe('A023 case-insensitive component identifiers', () => {
  it('groups all spellings of a conflicting identifier in the same namespace', () => {
    const event = audit([['one', 'rate'], ['one', 'Rate'], ['one', 'RATE'], ['two', 'RATE']]);
    expect(event.level).to.equal('warn');
    expect(event.opt.status).to.equal('fail');
    expect(event.opt.list).to.deep.equal([{space: 'one', ids: ['rate', 'Rate', 'RATE']}]);
  });

  it('allows matching names in separate namespaces', () => {
    const event = audit([['one', 'rate'], ['two', 'Rate']]);
    expect(event.level).to.equal('info');
    expect(event.opt.status).to.equal('pass');
  });

  it('finds namespace, function, unit and function argument conflicts', () => {
    const event = audit([['Model', 'same'], ['model', 'same']], [
      {action: 'defineFunction', id: 'scaleBy', arguments: ['x', 'X'], math: 'x + X'},
      {action: 'defineFunction', id: 'ScaleBy', arguments: ['x'], math: 'x'},
      {action: 'defineUnit', id: 'testUnit', units: 'second'},
      {action: 'defineUnit', id: 'TestUnit', units: 'second'}
    ], {checkUnits: true});
    expect(event.opt.list).to.deep.equal([
      {kind: 'namespace', ids: ['Model', 'model']},
      {kind: 'function', ids: ['scaleBy', 'ScaleBy']},
      {kind: 'unit', ids: ['testUnit', 'TestUnit']},
      {kind: 'function arguments', functionId: 'scaleBy', ids: ['x', 'X']}
    ]);
  });

  it('ignores unit identifiers by default and can disable component checks', () => {
    const event = audit([['one', 'rate'], ['one', 'RATE']], [
      {action: 'defineUnit', id: 'mM', units: 'mole/litre'},
      {action: 'defineUnit', id: 'mm', units: 'metre'}
    ], {checkComponents: false});
    expect(event.opt.status).to.equal('pass');
    expect(event.opt.list).to.deep.equal([]);
  });
});
