/* global describe, it */
const { expect } = require('chai');
const isolatedConfig = require('./isolated-config');
const { Builder } = require('../../src');

function audit(action) {
  const source = [
    {id: 'rate', class: 'Const', num: 1},
    {id: 'rate', class: 'Const', num: 2, action}
  ];
  const builder = new Builder({importModule: {source: 'model.json', type: 'json'}},
    () => JSON.stringify(source)).run();
  expect(builder.container.hetaErrors()).to.be.empty;
  builder.audit(isolatedConfig({
    id: 'audit',
    preflightChecks: {builderVersion: '*', unknownChecks: 'warn'},
    automaticChecks: {A007: {description: 'No implicit component replacements', severity: 'warn', options: {}}},
    manualChecks: {}
  }));
  return builder.container.defaultLogs.find(({opt}) => opt?.auditCode === 'A007');
}

describe('A007 implicit component replacement', () => {
  it('reports the existing compiler diagnostic for a repeated insert', () => {
    const event = audit('insert');
    expect(event.level).to.equal('warn');
    expect(event.opt.status).to.equal('fail');
    expect(event.opt.list).to.have.lengthOf(1);
    expect(event.opt.list[0]).to.include({diagnosticCode: 'COMPONENT_REPLACED', id: 'rate', space: 'nameless'});
  });

  it('passes when the component is explicitly replaced with forceInsert', () => {
    const event = audit('forceInsert');
    expect(event.level).to.equal('info');
    expect(event.opt.status).to.equal('pass');
  });
});
