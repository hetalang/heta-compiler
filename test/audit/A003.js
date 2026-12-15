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

function run(version, formats, severity = 'warn') {
  const builder = new Builder(version === undefined ? {} : {version});
  builder.audit(isolatedConfig({...base, automaticChecks: {A003: {
    description: 'Valid platform version format', severity, options: {formats}
  }}}));
  return builder.container.defaultLogs.find((event) => event.opt?.auditCode === 'A003');
}

describe('A003 platform version format', () => {
  it('accepts semver releases, prereleases and build metadata', () => {
    for (const version of ['1.2.3', '1.2.3-beta.1+build.5', 'v1.2.3']) {
      expect(run(version, ['semver']).opt.status, version).to.equal('pass');
    }
    for (const version of ['1.2', '^1.2.3', '1.2.3-01']) {
      expect(run(version, ['semver']).opt.status, version).to.equal('fail');
    }
  });

  it('checks date syntax without checking the calendar', () => {
    for (const version of ['2024-02-29', '2023-02-29', '2024-04-31', '0000-01-01', '2024-13-01']) {
      expect(run(version, ['date']).opt.status, version).to.equal('pass');
    }
    for (const version of ['2024-1-01', '2024-01-1', '2024-aa-01', '2024-01-01\n']) {
      expect(run(version, ['date']).opt.status, version).to.equal('fail');
    }
  });

  it('accepts only configured formats and validates date revisions', () => {
    expect(run('2024-02-29-0', ['date-revision']).opt.status).to.equal('pass');
    expect(run('2024-02-29-12', ['date-revision']).opt.status).to.equal('pass');
    expect(run('2023-02-29-1', ['date-revision']).opt.status).to.equal('pass');
    expect(run('2024-13-99-42', ['date-revision']).opt.status).to.equal('pass');
    expect(run('2024-02-29-x', ['date-revision']).opt.status).to.equal('fail');
    expect(run('2024-02-29', ['date-revision']).opt.status).to.equal('fail');
    expect(run('2024-02-29-1', ['date']).opt.status).to.equal('fail');
    expect(run('2024-02-29-1', ['semver', 'date-revision']).opt.status).to.equal('pass');
  });

  it('reports absent and invalid versions at the requested severity', () => {
    const missing = run(undefined, ['semver'], 'error');
    expect(missing.level).to.equal('error');
    expect(missing.opt).to.include({status: 'fail', version: undefined});
    expect(missing.opt.summary).to.include('missing');
    const invalid = run('  ', ['date'], 'warn');
    expect(invalid.level).to.equal('warn');
    expect(invalid.opt.summary).to.include('date');
    expect(run('1.2.3', ['semver'], 'error').level).to.equal('info');
  });

  it('rejects invalid check settings with the common diagnostic code', () => {
    for (const options of [{}, {formats: []}, {formats: 'semver'}, {formats: ['other']}, {formats: ['date'], extra: true}]) {
      expect(() => new Builder({}).audit(isolatedConfig({...base, automaticChecks: {A003: {severity: 'info', options}}})))
        .to.throw(HetaLevelError).with.property('opt').that.includes({diagnosticCode: 'AUDIT_CHECK_INVALID_OPTIONS', auditCode: 'A003'});
    }
  });

  it('does not execute or validate an ignored check', () => {
    const builder = new Builder({}).audit(isolatedConfig({...base, automaticChecks: {A003: {severity: 'ignore', options: {}}}}));
    expect(builder.container.defaultLogs.find((event) => event.opt?.auditCode === 'A003')?.opt.status)
      .to.equal('skipped');
  });
});
