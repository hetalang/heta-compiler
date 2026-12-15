/* global describe, it */
const { expect } = require('chai');
const isolatedConfig = require('./isolated-config');
const childProcess = require('node:child_process');
const { Builder } = require('../../src');

const config = {
  id: 'audit',
  preflightChecks: {builderVersion: '*', unknownChecks: 'warn'},
  automaticChecks: {A011: {description: 'Accessible links', severity: 'warn', options: {
    paths: ['notes', 'aux', 'aux.references'], timeout: 1250
  }}},
  manualChecks: {}
};

function build() {
  const source = [{
    id: 'rate',
    class: 'Const',
    num: 1,
    notes: '[Reference][ref] and https://example.test/ok.\n\n[ref]: https://example.test/missing',
    aux: {doi: '10.1234/abc', references: ['https://example.test/missing'], nullable: [null]}
  }];
  return new Builder({
    notes: 'https://example.test/platform',
    importModule: {source: 'model.json', type: 'json'}
  }, () => JSON.stringify(source)).run();
}

function result(builder) {
  return builder.container.defaultLogs.find((event) => event.opt?.auditCode === 'A011');
}

describe('A011 accessible component URLs', () => {
  it('checks nested and Markdown links once and reports their component paths synchronously', () => {
    const originalSpawnSync = childProcess.spawnSync;
    childProcess.spawnSync = (command, args, options) => {
      expect(JSON.parse(options.input)).to.deep.equal({
        urls: ['https://example.test/missing', 'https://example.test/ok'],
        timeout: 1250
      });
      return {status: 0, stdout: JSON.stringify([['https://example.test/missing', 'HTTP 404']])};
    };
    try {
      const builder = build();
      expect(builder.audit(isolatedConfig(config))).to.equal(builder);
      expect(result(builder).level).to.equal('warn');
      expect(result(builder).opt.list).to.deep.equal([{
        url: 'https://example.test/missing',
        reason: 'HTTP 404',
        locations: [
          {space: 'nameless', id: 'rate', path: 'notes'},
          {space: 'nameless', id: 'rate', path: 'aux.references[0]'}
        ]
      }]);
    } finally {
      childProcess.spawnSync = originalSpawnSync;
    }
  });

  it('rejects invalid timeouts', () => {
    const settings = config.automaticChecks.A011;
    const invalid = {...settings, options: {...settings.options, timeout: 0}};
    expect(() => build().audit(isolatedConfig({...config, automaticChecks: {A011: invalid}})))
      .to.throw('options.timeout');
  });
});
