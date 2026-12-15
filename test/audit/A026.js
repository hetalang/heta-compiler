/* global describe, it */
const { expect } = require('chai');
const isolatedConfig = require('./isolated-config');
const { Builder } = require('../../src');

function audit(source, options = {}) {
  const builder = new Builder({importModule: {source: 'model.json', type: 'json'}},
    () => JSON.stringify(source)).run();
  expect(builder.container.hetaErrors()).to.be.empty;
  builder.audit(isolatedConfig({
    id: 'audit',
    preflightChecks: {builderVersion: '*', unknownChecks: 'warn'},
    automaticChecks: {A026: {description: 'Namespaces must not be empty', severity: 'warn', options}},
    manualChecks: {}
  }));
  return builder.container.defaultLogs.find(({opt}) => opt?.auditCode === 'A026');
}

describe('A026 empty namespaces', () => {
  it('reports named namespaces with only the default time scale', () => {
    const event = audit([
      {action: 'setNS', space: 'emptyConcrete'},
      {action: 'setNS', space: 'emptyAbstract', type: 'abstract'},
      {action: 'setNS', space: 'model'},
      {id: 'p', class: 'Const', space: 'model', num: 1}
    ]);
    expect(event.level).to.equal('warn');
    expect(event.opt.status).to.equal('fail');
    expect(event.opt.list).to.deep.equal([
      {space: 'emptyConcrete', type: 'concrete'},
      {space: 'emptyAbstract', type: 'abstract'}
    ]);
  });

  it('reports an empty model in the default namespace', () => {
    expect(audit([]).opt.list).to.deep.equal([{space: 'nameless', type: 'concrete'}]);
  });

  it('passes when the named model has a component', () => {
    const event = audit([{action: 'setNS', space: 'model'}, {id: 'p', class: 'Const', space: 'model', num: 1}]);
    expect(event.level).to.equal('info');
    expect(event.opt.status).to.equal('pass');
  });

  it('can report an empty nameless namespace alongside a populated named namespace', () => {
    const event = audit([
      {action: 'setNS', space: 'model'},
      {id: 'p', class: 'Const', space: 'model', num: 1}
    ], {checkNameless: true});
    expect(event.opt.list).to.deep.equal([{space: 'nameless', type: 'concrete'}]);
  });

  it('can ignore nameless even when it is the only namespace', () => {
    expect(audit([], {checkNameless: false}).opt.status).to.equal('pass');
  });
});
