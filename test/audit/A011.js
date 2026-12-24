/* global describe, it */
const { expect } = require('chai');
const isolatedConfig = require('./isolated-config');
const childProcess = require('node:child_process');
const { Builder } = require('../../src');

const config = {
  id: 'audit',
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
    const requested = [];
    childProcess.spawnSync = (command, args) => {
      expect(command).to.equal('curl');
      expect(args[args.indexOf('--max-time') + 1]).to.equal('1.25');
      const url = args[args.indexOf('--url') + 1];
      requested.push(url);
      return {status: 0, stdout: url.endsWith('/missing') ? '\n404' : '\n200'};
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
      expect(requested).to.deep.equal(['https://example.test/missing', 'https://example.test/ok']);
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
