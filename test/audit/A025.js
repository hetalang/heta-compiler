/* global describe, it */
const { expect } = require('chai');
const isolatedConfig = require('./isolated-config');
const { Builder } = require('../../src');

describe('A025 equivalent built-in units', () => {
  it('finds aliases, including chained aliases, and distinguishes scales and custom units', () => {
    const source = [
      {id: 'mySecond', units: 'second'},
      {id: 'aliasOfAlias', units: 'mySecond'},
      {id: 'twiceAsLong', units: '(2second)'},
      {id: 'sameCustomScale', units: 'twiceAsLong'},
      {id: 'myVolume', units: '(0.1 metre)^3'}
    ].map((item) => ({action: 'defineUnit', ...item}));
    const builder = new Builder({importModule: {source: 'model.json', type: 'json'}},
      () => JSON.stringify(source)).run();
    expect(builder.container.hetaErrors()).to.be.empty;
    builder.audit(isolatedConfig({
      id: 'audit',
      preflightChecks: {builderVersion: '*', unknownChecks: 'warn'},
      automaticChecks: {A025: {description: 'Prefer built-in units', severity: 'warn', options: {}}},
      manualChecks: {}
    }));
    const event = builder.container.defaultLogs.find(({opt}) => opt?.auditCode === 'A025');
    expect(event.level).to.equal('warn');
    expect(event.opt.status).to.equal('fail');
    expect(event.opt.list).to.deep.equal([
      {id: 'mySecond', equivalents: ['second']},
      {id: 'aliasOfAlias', equivalents: ['second']},
      {id: 'myVolume', equivalents: ['litre']}
    ]);
  });
});
