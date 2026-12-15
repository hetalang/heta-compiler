/* global describe, it */
const { expect } = require('chai');
const isolatedConfig = require('./isolated-config');
const { Builder } = require('../../src');

function audit(maxDepth) {
  const source = [
    {id: 'leaf', class: 'Const', num: 1},
    {id: 'base', class: 'Record', assignments: {start_: 'leaf'}},
    {id: 'rule', class: 'Record', assignments: {ode_: 'base'}},
    {id: 'head', class: 'Record', assignments: {start_: 'leaf + rule'}}
  ];
  const builder = new Builder({importModule: {source: 'model.json', type: 'json'}},
    () => JSON.stringify(source)).run();
  expect(builder.container.hetaErrors()).to.be.empty;
  builder.audit(isolatedConfig({
    id: 'audit',
    preflightChecks: {builderVersion: '*', unknownChecks: 'warn'},
    automaticChecks: {A022: {description: 'Limit dependency depth', severity: 'warn', options: {maxDepth}}},
    manualChecks: {}
  }));
  return builder.container.defaultLogs.find(({opt}) => opt?.auditCode === 'A022');
}

describe('A022 expression dependency depth', () => {
  it('counts links in the longest chain within the assignment context', () => {
    const event = audit(2);
    expect(event.level).to.equal('warn');
    expect(event.opt.status).to.equal('fail');
    expect(event.opt.list).to.deep.equal([
      {space: 'nameless', id: 'head', context: 'start_', depth: 3, chain: ['head', 'rule', 'base', 'leaf']}
    ]);
  });

  it('passes when the longest chain equals the limit', () => {
    const event = audit(3);
    expect(event.level).to.equal('info');
    expect(event.opt.status).to.equal('pass');
  });

  it('rejects a negative maximum depth', () => {
    expect(() => audit(-1)).to.throw('options.maxDepth');
  });
});
