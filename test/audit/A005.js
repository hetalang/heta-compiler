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

function run(range, versions, severity = 'warn') {
  const builder = new Builder(range === undefined ? {} : {builderVersion: range});
  builder.audit(isolatedConfig({...base, automaticChecks: {A005: {
    description: 'Platform must support required Heta Compiler versions', severity, options: {versions}
  }}}));
  return builder.container.defaultLogs.find((event) => event.opt?.auditCode === 'A005');
}

describe('A005 required compiler versions', () => {
  it('passes only when every required version satisfies the platform range', () => {
    const passed = run('>=0.0.1', ['0.1.0', '1.0.0'], 'error');
    expect(passed.level).to.equal('info');
    expect(passed.opt).to.include({status: 'pass', builderVersion: '>=0.0.1'});
    expect(passed.opt.list).to.deep.equal([]);
    const failed = run('>=0.0.1', ['0.0.0', '1.0.0'], 'warn');
    expect(failed.level).to.equal('warn');
    expect(failed.opt.status).to.equal('fail');
    expect(failed.opt.list).to.deep.equal(['0.0.0']);
    expect(failed.opt.summary).to.include('0.0.0');
  });

  it('rejects only a standalone wildcard in the platform requirement', () => {
    for (const range of ['*', '  *  ']) {
      const event = run(range, ['0.12.4'], 'error');
      expect(event.level).to.equal('error');
      expect(event.opt.status).to.equal('fail');
      expect(event.opt.summary).to.include('must not be "*"');
    }
    expect(run('>=0.0.0', ['0.12.4']).opt.status).to.equal('pass');
    expect(run('0.12.*', ['0.12.4']).opt.status).to.equal('pass');
  });

  it('handles prerelease versions like Builder', () => {
    expect(run('>=0.0.0', ['0.0.1-alpha.1', '1.0.0']).opt.status).to.equal('pass');
    expect(run('>=0.0.1', ['1.0.0-alpha.1']).opt.status).to.equal('pass');
    expect(run('>=0.0.1', ['0.0.1-alpha.1']).opt.status).to.equal('fail');
  });

  it('keeps wildcard valid for compilation and A002', () => {
    const builder = new Builder({builderVersion: '*'});
    expect(builder.logger.hasErrors).to.equal(false);
    builder.audit(isolatedConfig({...base, automaticChecks: {A002: {severity: 'error', options: {paths: ['builderVersion']}}}}));
    const event = builder.container.defaultLogs.find((entry) => entry.opt?.auditCode === 'A002');
    expect(event.opt.status).to.equal('pass');
  });

  it('fails when the platform compiler version requirement is absent or empty', () => {
    for (const range of [undefined, '', '  ']) {
      const event = run(range, ['0.12.4'], 'error');
      expect(event.level).to.equal('error');
      expect(event.opt.status).to.equal('fail');
      expect(event.opt.summary).to.include('missing or empty');
    }
  });

  it('rejects invalid check settings with the common diagnostic code', () => {
    for (const options of [{}, {versions: []}, {versions: '0.12.4'}, {versions: [4]}, {versions: ['^0.12.4']}, {versions: ['not-a-version']}, {versions: ['0.12.4'], extra: true}]) {
      expect(() => new Builder({}).audit(isolatedConfig({...base, automaticChecks: {A005: {severity: 'info', options}}})))
        .to.throw(HetaLevelError).with.property('opt').that.includes({diagnosticCode: 'AUDIT_CHECK_INVALID_OPTIONS', auditCode: 'A005'});
    }
  });

  it('does not execute or validate an ignored check', () => {
    const builder = new Builder({}).audit(isolatedConfig({...base, automaticChecks: {A005: {severity: 'ignore', options: {}}}}));
    expect(builder.container.defaultLogs.find((event) => event.opt?.auditCode === 'A005')?.opt.status)
      .to.equal('skipped');
  });
});
