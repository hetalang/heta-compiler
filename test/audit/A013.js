/* global describe, it */
const { expect } = require('chai');
const isolatedConfig = require('./isolated-config');
const { Builder } = require('../../src');

function audit(unitsCheck, source) {
  const builder = new Builder({
    options: {unitsCheck},
    importModule: {source: 'model.json', type: 'json'}
  }, () => JSON.stringify(source)).run();

  builder.audit(isolatedConfig({
    id: 'audit',
    preflightChecks: {builderVersion: '*', unknownChecks: 'warn'},
    automaticChecks: {A013: {description: 'Valid and consistent units', severity: 'error', options: {}}},
    manualChecks: {}
  }));
  return builder.container.defaultLogs;
}

describe('A013 valid and consistent units', () => {
  it('fails with the configured severity when the compiler reports missing units', () => {
    const logs = audit(true, [{id: 'rate', class: 'Const', num: 1}]);
    const event = logs.find(({opt}) => opt?.auditCode === 'A013');
    expect(event.level).to.equal('error');
    expect(event.opt.status).to.equal('fail');
    expect(event.opt.list.map(({diagnosticCode, id}) => ({diagnosticCode, id})))
      .to.deep.equal([{diagnosticCode: 'MISSING_UNIT', id: 'rate'}]);
  });

  it('leaves explicit time units and unit terms to their dedicated rules', () => {
    const logs = audit(true, [{id: 'otherTime', class: 'TimeScale', units: 'mole'}]);
    const codes = logs.map(({opt}) => opt?.diagnosticCode);
    expect(codes).to.include.members(['UNDEFINED_TIME_UNIT', 'UNIT_TERM_MISMATCH']);
    const event = logs.find(({opt}) => opt?.auditCode === 'A013');
    expect(event.level).to.equal('info');
    expect(event.opt.status).to.equal('pass');
  });

  it('reports skipped when unit checks are disabled', () => {
    const logs = audit(false, []);
    const event = logs.find(({opt}) => opt?.auditCode === 'A013');
    expect(event.level).to.equal('info');
    expect(event.opt.status).to.equal('skipped');
  });
});
