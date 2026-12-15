/* global describe, it */
const { expect } = require('chai');
const isolatedConfig = require('./isolated-config');
const { Builder } = require('../../src');

function audit(source, pattern = '^[a-zA-Z][a-zA-Z0-9_]*$') {
  const builder = new Builder({importModule: {source: 'model.json', type: 'json'}},
    () => JSON.stringify(source)).run();
  expect(builder.container.hetaErrors()).to.be.empty;
  builder.audit(isolatedConfig({
    id: 'audit',
    preflightChecks: {builderVersion: '*', unknownChecks: 'warn'},
    automaticChecks: {A036: {description: 'Identifier naming convention', severity: 'warn', options: {pattern}}},
    manualChecks: {}
  }));
  return builder.container.defaultLogs.find(({opt}) => opt?.auditCode === 'A036');
}

describe('A036 identifier naming convention', () => {
  it('reports identifiers that do not match the configured pattern', () => {
    const event = audit([
      {id: '_rate', class: 'Const', num: 1},
      {id: 'rate_2', class: 'Const', num: 1},
      {id: 'convert', action: 'defineFunction', arguments: ['_x'], math: '_x'}
    ]);
    expect(event.level).to.equal('warn');
    expect(event.opt.status).to.equal('fail');
    expect(event.opt.list).to.deep.equal([
      {id: '_rate', kind: 'component', space: 'nameless'},
      {id: '_x', kind: 'function argument', functionId: 'convert'}
    ]);
  });

  it('passes when the identifiers follow the pattern', () => {
    const event = audit([{id: 'rate_2', class: 'Const', num: 1}]);
    expect(event.level).to.equal('info');
    expect(event.opt.status).to.equal('pass');
  });

  it('rejects invalid regular expressions as a configuration error', () => {
    expect(() => audit([], '[')).to.throw('options.pattern').with.property('opt').that.includes({
      diagnosticCode: 'AUDIT_CHECK_INVALID_OPTIONS', auditCode: 'A036', path: 'options.pattern'
    });
  });
});
