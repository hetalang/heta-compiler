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

function run(files, read, severity = 'warn') {
  const builder = new Builder({}, read);
  builder.audit(isolatedConfig({...base, automaticChecks: {A001: {
    description: 'Required non-empty project files', severity, options: {files}
  }}}));
  return builder.container.defaultLogs.find((event) => event.opt?.auditCode === 'A001');
}

describe('A001 required non-empty project files', () => {
  it('accepts strings and byte arrays and at least one valid alternative per group', () => {
    const calls = [];
    const event = run(['platform.yml', ['README.md', 'README.txt'], 'AUDIT.md'], (file) => {
      calls.push(file);
      if (file === 'README.md') return ' \n\t';
      if (file === 'README.txt') return new Uint8Array([79, 75]);
      return 'content';
    });
    expect(event.level).to.equal('info');
    expect(event.opt).to.include({status: 'pass', summary: ''});
    expect(event.opt.list).to.deep.equal([]);
    expect(calls).to.deep.equal(['platform.yml', 'README.md', 'README.txt', 'AUDIT.md']);
  });

  it('reports missing, empty and unreadable files in unsatisfied groups', () => {
    const event = run(['absent', ['empty', 'locked'], 'bytes'], (file) => {
      if (file === 'absent') throw Object.assign(new Error('missing'), {code: 'ENOENT'});
      if (file === 'empty') return ' \r\n';
      if (file === 'locked') throw Object.assign(new Error('permission denied'), {code: 'EACCES'});
      return new Uint8Array([32, 10]);
    }, 'error');
    expect(event.level).to.equal('error');
    expect(event.opt.status).to.equal('fail');
    expect(event.opt.list).to.deep.equal([
      {alternatives: [{file: 'absent', reason: 'missing'}]},
      {alternatives: [{file: 'empty', reason: 'empty'}, {file: 'locked', reason: 'unreadable', detail: 'permission denied'}]},
      {alternatives: [{file: 'bytes', reason: 'empty'}]}
    ]);
    expect(event.opt.summary).to.include('permission denied');
  });

  it('does not report a failed alternative if another one is valid', () => {
    const calls = [];
    const event = run([['locked', 'good', 'unused']], (file) => {
      calls.push(file);
      if (file === 'locked') throw new Error('permission denied');
      return 'content';
    });
    expect(event.opt.status).to.equal('pass');
    expect(calls).to.deep.equal(['locked', 'good']);
  });

  it('reports an unavailable or incorrectly implemented read handler', () => {
    for (const [handler, message] of [[undefined, 'File read is not set for Builder'], [() => undefined, 'must return a string or byte array']]) {
      const event = run(['required.txt'], handler);
      expect(event.opt.status).to.equal('fail');
      expect(event.opt.list[0].alternatives[0].reason).to.equal('unreadable');
      expect(event.opt.summary).to.include(message);
    }
  });

  it('rejects invalid options with the shared diagnostic code', () => {
    for (const options of [{}, {files: 'README.md'}, {files: [[]]}, {files: [42]}, {files: ['  ']}, {files: [], extra: true}]) {
      const builder = new Builder({}, () => 'content');
      expect(() => builder.audit(isolatedConfig({...base, automaticChecks: {A001: {severity: 'info', options}}})))
        .to.throw(HetaLevelError).with.property('opt').that.includes({diagnosticCode: 'AUDIT_CHECK_INVALID_OPTIONS', auditCode: 'A001'});
    }
  });

  it('does not read files when the check is ignored', () => {
    const builder = new Builder({}, () => { throw new Error('unexpected read'); });
    builder.audit(isolatedConfig({...base, automaticChecks: {A001: {severity: 'ignore', options: {}}}}));
    expect(builder.container.defaultLogs.find((event) => event.opt?.auditCode === 'A001')?.opt.status)
      .to.equal('skipped');
  });
});
