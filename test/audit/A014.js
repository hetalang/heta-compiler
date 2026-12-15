/* global describe, it */
const { expect } = require('chai');
const isolatedConfig = require('./isolated-config');
const { Builder } = require('../../src');

function audit(unitsCheck, units) {
  const builder = new Builder({
    options: {unitsCheck},
    importModule: {source: 'model.json', type: 'json'}
  }, () => JSON.stringify([{id: 'otherTime', class: 'TimeScale', units}])).run();

  builder.audit(isolatedConfig({
    id: 'audit',
    preflightChecks: {builderVersion: '*', unknownChecks: 'warn'},
    automaticChecks: {A014: {description: 'Valid unit terms', severity: 'warn', options: {}}},
    manualChecks: {}
  }));
  return builder.container.defaultLogs.find(({opt}) => opt?.auditCode === 'A014');
}

describe('A014 valid unit terms', () => {
  it('uses the unit term diagnostics even when unitsCheck is disabled', () => {
    for (const unitsCheck of [true, false]) {
      const event = audit(unitsCheck, 'mole');
      expect(event.level).to.equal('warn');
      expect(event.opt.status).to.equal('fail');
      expect(event.opt.list).to.have.lengthOf(1);
      expect(event.opt.list[0]).to.include({diagnosticCode: 'UNIT_TERM_MISMATCH', id: 'otherTime'});
    }
  });

  it('passes when the compiler finds no unit term issues', () => {
    const event = audit(false, 'second');
    expect(event.level).to.equal('info');
    expect(event.opt).to.include({status: 'pass', summary: ''});
  });
});
