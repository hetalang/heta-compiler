/* global describe, it */
const { expect } = require('chai');
const isolatedConfig = require('./isolated-config');
const { Builder } = require('../../src');
const { execFileSync } = require('node:child_process');
const path = require('node:path');

describe('Audit public API', () => {
  it('loads the compiler without the audit when only the web entry point is used', () => {
    expect(Builder.prototype.audit).to.be.a('function');
    execFileSync(process.execPath, ['-e', `
      const assert = require('node:assert/strict');
      const {Builder: WebBuilder} = require('./src/web');
      assert.equal(WebBuilder.prototype.audit, undefined);
      assert.ok(!Object.keys(require.cache).includes(require.resolve('./src/audit/run')));
    `], {cwd: path.resolve(__dirname, '../..')});
  });

  it('exposes audit when the CLI entry point is used', () => {
    execFileSync(process.execPath, ['-e', `
      const assert = require('node:assert/strict');
      const {Builder} = require('./src/cli');
      assert.equal(typeof Builder.prototype.audit, 'function');
    `], {cwd: path.resolve(__dirname, '../..')});
  });

  it('runs an audit synchronously after a build', () => {
    const builder = new Builder({id: 'example', importModule: {source: 'model.json', type: 'json'}},
      () => '[{"id":"k","class":"Const","num":1}]').run();
    expect(builder.logger.hasErrors).to.equal(false);
    expect(builder.audit(isolatedConfig({
      id: 'audit',
      preflightChecks: {builderVersion: '*', unknownChecks: 'warn'},
      automaticChecks: {A002: {severity: 'error', options: {paths: ['id']}}},
      manualChecks: {}
    }))).to.equal(builder);
    expect(builder.container.defaultLogs.find(({opt}) => opt?.auditCode === 'A002')?.opt.status).to.equal('pass');
  });
});
