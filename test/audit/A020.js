/* global describe, it */
const { expect } = require('chai');
const isolatedConfig = require('./isolated-config');
const { Builder } = require('../../src');

function audit(values, options = {path: 'aux.method', allowedValues: ['taken', 'fitted', 'assumed']}) {
  const source = values.map((value, index) => ({
    id: `p${index}`, class: 'Const', num: 1, aux: value === undefined ? {} : {method: value}
  }));
  const builder = new Builder({importModule: {source: 'model.json', type: 'json'}},
    () => JSON.stringify(source)).run();
  builder.audit(isolatedConfig({
    id: 'audit',
    preflightChecks: {builderVersion: '*', unknownChecks: 'warn'},
    automaticChecks: {A020: {description: 'Source method follows vocabulary', severity: 'warn', options}},
    manualChecks: {}
  }));
  return builder.container.defaultLogs.find(({opt}) => opt?.auditCode === 'A020');
}

describe('A020 source method vocabulary', () => {
  it('passes for allowed terms and ignores absent values', () => {
    const event = audit(['taken', 'fitted', 'assumed', undefined]);
    expect(event.level).to.equal('info');
    expect(event.opt.status).to.equal('pass');
  });

  it('reports present values outside the vocabulary', () => {
    const event = audit(['Fitted', '', ['taken'], 'other']);
    expect(event.level).to.equal('warn');
    expect(event.opt.status).to.equal('fail');
    expect(event.opt.list.map(({id, path, value}) => [id, path, value])).to.deep.equal([
      ['p0', 'aux.method', 'Fitted'],
      ['p1', 'aux.method', ''],
      ['p2', 'aux.method', ['taken']],
      ['p3', 'aux.method', 'other']
    ]);
  });

  it('rejects invalid rule options', () => {
    expect(() => audit([], {path: 'aux..method', allowedValues: ['taken']})).to.throw('options.path');
    expect(() => audit([], {path: 'aux.method', allowedValues: []})).to.throw('options.allowedValues');
  });
});
