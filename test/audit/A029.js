/* global describe, it */
const { expect } = require('chai');
const isolatedConfig = require('./isolated-config');
const { Builder } = require('../../src');

function audit(constants) {
  const source = constants.map((constant) => ({class: 'Const', ...constant}));
  const builder = new Builder({importModule: {source: 'model.json', type: 'json'}},
    () => JSON.stringify(source)).run();
  expect(builder.container.hetaErrors()).to.be.empty;
  builder.audit(isolatedConfig({
    id: 'audit',
    preflightChecks: {builderVersion: '*', unknownChecks: 'warn'},
    automaticChecks: {A029: {description: 'Non-negative constants', severity: 'warn', options: {}}},
    manualChecks: {}
  }));
  return builder.container.defaultLogs.find(({opt}) => opt?.auditCode === 'A029');
}

describe('A029 non-negative constant values', () => {
  it('reports the negative value of a constant', () => {
    const event = audit([{id: 'negative', num: -0.5}, {id: 'zero', num: 0}]);
    expect(event.level).to.equal('warn');
    expect(event.opt.status).to.equal('fail');
    expect(event.opt.list).to.deep.equal([
      {space: 'nameless', id: 'negative', path: 'num', value: -0.5}
    ]);
  });

  it('accepts zero and checks the value independently of fitting bounds', () => {
    const event = audit([{id: 'zero', num: 0}, {id: 'positive', num: 1, lower: -1}]);
    expect(event.level).to.equal('info');
    expect(event.opt.status).to.equal('pass');
  });
});
