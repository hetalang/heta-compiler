/* global describe, it */
const path = require('path');
const { expect } = require('chai');
const isolatedConfig = require('./isolated-config');
const { Builder } = require('../../src');
const HetaLevelError = require('../../src/heta-level-error');

function audit(source, files = {}, options = {allowedSourceDirs: ['src', 'model']}) {
  const reads = [];
  const builder = new Builder({importModule: {source, type: 'json'}}, (filename) => {
    const key = filename.split(path.sep).join('/');
    reads.push(key);
    return files[key] || '[]';
  }).run();
  const check = {description: 'Single source directory', severity: 'warn', options};
  builder.audit(isolatedConfig({
    id: 'audit',
    preflightChecks: {builderVersion: '*', unknownChecks: 'warn'},
    automaticChecks: {A009: check},
    manualChecks: {}
  }));
  const event = builder.container.defaultLogs.find((event) => event.opt?.auditCode === 'A009');
  return {event, reads};
}

function include(source, type = 'json') {
  return JSON.stringify([{action: 'include', source, type}]);
}

describe('A009 single source directory', () => {
  it('follows nested includes without reading unused files or re-reading modules', () => {
    const {event, reads} = audit('./model/index.json', {
      'model/index.json': include('sub/data.json'),
      'model/sub/data.json': include('../units.yaml', 'yaml'),
      'src/unused.json': '[]'
    });
    expect(reads).to.deep.equal(['model/index.json', 'model/sub/data.json', 'model/units.yaml']);
    expect(event.level).to.equal('info');
    expect(event.opt).to.include({status: 'pass', summary: ''});
  });

  it('rejects an entry at the project root', () => {
    const {event} = audit('index.json');
    expect(event.opt.status).to.equal('fail');
    expect(event.opt.list).to.deep.equal(['index.json']);
  });

  for (const other of ['model', 'src-other', '../shared']) {
    it(`rejects transitive includes from ${other}`, () => {
      const {event} = audit('src/index.json', {
        'src/index.json': include('sub/data.json'),
        'src/sub/data.json': include(`../../${other}/units.yaml`, 'yaml')
      });
      expect(event.level).to.equal('warn');
      expect(event.opt.status).to.equal('fail');
      expect(event.opt.list).to.deep.equal([path.join(other, 'units.yaml')]);
    });
  }

  it('rejects invalid directory options', () => {
    for (const allowedSourceDirs of [undefined, [], [' '], ['.'], ['../shared'], ['/src']]) {
      expect(() => audit('src/index.json', {}, {allowedSourceDirs}))
        .to.throw(HetaLevelError).with.property('opt').that.includes({
          diagnosticCode: 'AUDIT_CHECK_INVALID_OPTIONS', auditCode: 'A009'
        });
    }
  });
});
