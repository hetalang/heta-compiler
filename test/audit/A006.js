/* global describe, it */
const { expect } = require('chai');
const isolatedConfig = require('./isolated-config');
const { Builder } = require('../../src');
const HetaLevelError = require('../../src/heta-level-error');

const base = {
  id: 'audit',
  manualChecks: {}
};

function run(exports, formats, severity = 'warn') {
  const builder = new Builder({export: exports}, () => { throw new Error('Unexpected file read'); });
  builder.audit(isolatedConfig({...base, automaticChecks: {A006: {
    description: 'Required model export formats', severity, options: {formats}
  }}}));
  return builder.container.defaultLogs.find((event) => event.opt?.auditCode === 'A006');
}

describe('A006 required export formats', () => {
  it('accepts all configured formats without regard to case or file paths', () => {
    const event = run([{format: 'JSON', filepath: 'output'}, {format: 'yaml', spaceFilter: 'subset'}], ['json', 'YAML'], 'error');
    expect(event.level).to.equal('info');
    expect(event.opt).to.include({status: 'pass', summary: ''});
    expect(event.opt.list).to.deep.equal([]);
  });

  it('reports every missing format using the configured severity', () => {
    const event = run([{format: 'JSON'}], ['json', 'DynMS', 'XLSX'], 'warn');
    expect(event.level).to.equal('warn');
    expect(event.opt.status).to.equal('fail');
    expect(event.opt.list).to.deep.equal(['DynMS', 'XLSX']);
    expect(event.opt.summary).to.include('DynMS, XLSX');
    expect(run([], ['json'], 'error').level).to.equal('error');
  });

  it('uses the registered format name when it differs from the exporter format', () => {
    expect(run([{format: 'HetaCode'}], ['hetacode']).opt.status).to.equal('pass');
  });

  it('rejects inline exports before auditing the effective configuration', () => {
    const builder = new Builder({});
    builder.container.export({format: 'json'});
    builder.audit(isolatedConfig({...base, automaticChecks: {A006: {severity: 'warn', options: {formats: ['JSON']}}}}));
    expect(builder.exportArray).to.be.empty;
    expect(builder.container.defaultLogs.some(({opt}) => opt?.diagnosticCode === 'UNSUPPORTED_INLINE_EXPORT')).to.equal(true);
    expect(builder.container.defaultLogs.some(({opt}) => opt?.auditCode === 'A006')).to.equal(false);
  });

  it('rejects invalid check settings with the common diagnostic code', () => {
    for (const options of [{}, {formats: []}, {formats: 'json'}, {formats: [4]}, {formats: [' ']}, {formats: ['json'], extra: true}]) {
      expect(() => new Builder({}).audit(isolatedConfig({...base, automaticChecks: {A006: {severity: 'info', options}}})))
        .to.throw(HetaLevelError).with.property('opt').that.includes({diagnosticCode: 'AUDIT_CHECK_INVALID_OPTIONS', auditCode: 'A006'});
    }
  });

  it('does not execute or validate an ignored check', () => {
    const builder = new Builder({}).audit(isolatedConfig({...base, automaticChecks: {A006: {severity: 'ignore', options: {}}}}));
    expect(builder.container.defaultLogs.find((event) => event.opt?.auditCode === 'A006')?.opt.status)
      .to.equal('skipped');
  });
});
