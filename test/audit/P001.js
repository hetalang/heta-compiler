/* global describe, it */
const {expect} = require('chai');
const semver = require('semver');
const {Builder} = require('../../src');
const {version} = require('../../package.json');
const isolatedConfig = require('./isolated-config');

function config(builderVersion, severity = 'error') {
  return isolatedConfig({
    preflightChecks: {
      P001: {description: 'Compiler version requirement', severity, options: {builderVersion}}
    }
  });
}

describe('P001 running compiler version', () => {
  it('passes when the running compiler satisfies the requirement', () => {
    const builder = new Builder({}).audit(config(version));
    const [event] = builder.container.defaultLogs.filter(({opt}) => opt?.auditCode);
    expect(event.msg).to.equal('[P001] Compiler version requirement: PASS');
    expect(event.opt).to.include({auditCode: 'P001', status: 'pass', version, builderVersion: version});
  });

  it('reports an incompatible version before the automatic checks', () => {
    const required = semver.inc(version, 'major');
    const builder = new Builder({}).audit(config(required));
    const events = builder.container.defaultLogs.filter(({opt}) => opt?.auditCode);
    expect(events[0].level).to.equal('error');
    expect(events[0].opt).to.include({auditCode: 'P001', status: 'fail', version, builderVersion: required});
    expect(events[0].msg).to.include('FAIL\n').and.to.include(required);
    expect(events.slice(0, 3).map(({opt}) => opt.auditCode)).to.deep.equal(['P001', 'P002', 'A000']);
  });

  it('skips an ignored rule and rejects invalid version ranges on active rules', () => {
    const builder = new Builder({}).audit(config('invalid', 'ignore'));
    expect(builder.container.defaultLogs.find(({opt}) => opt?.auditCode === 'P001').opt.status).to.equal('skipped');
    expect(() => new Builder({}).audit(config('invalid'))).to.throw('options.builderVersion')
      .with.property('opt').that.includes({auditCode: 'P001', diagnosticCode: 'AUDIT_CHECK_INVALID_OPTIONS'});
  });
});
