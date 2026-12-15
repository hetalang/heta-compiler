/* global describe, it */
const { expect } = require('chai');
const isolatedConfig = require('./isolated-config');
const { Builder } = require('../../src');
const HetaLevelError = require('../../src/heta-level-error');

const base = {
  id: 'audit',
  preflightChecks: {builderVersion: '*', unknownChecks: 'warn'},
  manualChecks: {}
};

function run(options, severity = 'warn') {
  const builder = new Builder(options === undefined ? {} : {options});
  builder.audit(isolatedConfig({...base, automaticChecks: {A004: {
    description: 'Unit consistency checking must be enabled', severity, options: {}
  }}}));
  return builder.container.defaultLogs.find((event) => event.opt?.auditCode === 'A004');
}

describe('A004 unit checking configuration', () => {
  it('passes at info level when unitsCheck is enabled', () => {
    const event = run({unitsCheck: true}, 'error');
    expect(event.level).to.equal('info');
    expect(event.opt).to.include({status: 'pass', unitsCheck: true, summary: ''});
  });

  it('fails at the configured level when unitsCheck is disabled or omitted', () => {
    for (const options of [undefined, {unitsCheck: false}]) {
      const event = run(options, 'error');
      expect(event.level).to.equal('error');
      expect(event.opt).to.include({status: 'fail', unitsCheck: false});
      expect(event.opt.summary).to.include('--units-check');
    }
  });

  it('rejects unknown rule options', () => {
    expect(() => new Builder({}).audit(isolatedConfig({...base, automaticChecks: {A004: {severity: 'info', options: {unexpected: true}}}})))
      .to.throw(HetaLevelError).with.property('opt').that.includes({diagnosticCode: 'AUDIT_CHECK_INVALID_OPTIONS', auditCode: 'A004', path: 'options.unexpected'});
  });

  it('does not execute or validate an ignored check', () => {
    const builder = new Builder({}).audit(isolatedConfig({...base, automaticChecks: {A004: {severity: 'ignore', options: {unexpected: true}}}}));
    expect(builder.container.defaultLogs.find((event) => event.opt?.auditCode === 'A004')?.opt.status)
      .to.equal('skipped');
  });
});
