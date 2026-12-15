/* global describe, it */
const { expect } = require('chai');
const { Builder } = require('../../src');
const { execFileSync } = require('node:child_process');
const path = require('node:path');

describe('Linter public API', () => {
  it('loads the compiler without the linter when only the web entry point is used', () => {
    expect(Builder.prototype.lint).to.be.a('function');
    execFileSync(process.execPath, ['-e', `
      const assert = require('node:assert/strict');
      const {Builder: WebBuilder} = require('./src/web');
      assert.equal(WebBuilder.prototype.lint, undefined);
      assert.ok(!Object.keys(require.cache).includes(require.resolve('./src/linter/run')));
    `], {cwd: path.resolve(__dirname, '../..')});
  });

  it('exposes lint when the CLI entry point is used', () => {
    execFileSync(process.execPath, ['-e', `
      const assert = require('node:assert/strict');
      const {Builder} = require('./src/cli');
      assert.equal(typeof Builder.prototype.lint, 'function');
    `], {cwd: path.resolve(__dirname, '../..')});
  });

  it('runs an audit synchronously after a build', () => {
    const builder = new Builder({id: 'example', importModule: {source: 'model.json', type: 'json'}},
      () => '[{"id":"k","class":"Const","num":1}]').run();
    expect(builder.logger.hasErrors).to.equal(false);
    expect(builder.lint({
      id: 'audit',
      preflightChecks: {builderVersion: '*', missingChecks: 'error', unknownChecks: 'warn'},
      automaticChecks: {A002: {severity: 'error', options: {paths: ['id']}}},
      manualChecks: {}
    })).to.equal(builder);
    expect(builder.container.defaultLogs.find(({opt}) => opt?.auditCode === 'A002')?.opt.status).to.equal('pass');
  });
});
