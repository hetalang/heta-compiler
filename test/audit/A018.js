/* global describe, it */
const { expect } = require('chai');
const isolatedConfig = require('./isolated-config');
const childProcess = require('node:child_process');
const { Builder } = require('../../src');

describe('A018 DOI identifiers', () => {
  it('resolves each identifier once and rejects URL values', () => {
    const source = [
      {id: 'a', class: 'Const', num: 1, aux: {doi: ['10.1234/abc', 'https://doi.org/10.1234/abc']}},
      {id: 'b', class: 'Const', num: 1, aux: {doi: '10.1234/abc'}},
      {id: 'c', class: 'Const', num: 1}
    ];
    const builder = new Builder({importModule: {source: 'model.json', type: 'json'}},
      () => JSON.stringify(source)).run();
    const originalSpawnSync = childProcess.spawnSync;
    childProcess.spawnSync = (command, args, options) => {
      expect(JSON.parse(options.input)).to.deep.equal({urls: ['https://doi.org/10.1234/abc'], timeout: 500});
      return {status: 0, stdout: JSON.stringify([['https://doi.org/10.1234/abc', 'HTTP 404']])};
    };
    try {
      builder.audit(isolatedConfig({
        id: 'audit',
        preflightChecks: {builderVersion: '*', unknownChecks: 'warn'},
        automaticChecks: {A018: {description: 'Resolvable DOI', severity: 'warn', options: {path: 'aux.doi', timeout: 500}}},
        manualChecks: {}
      }));
    } finally {
      childProcess.spawnSync = originalSpawnSync;
    }
    const event = builder.container.defaultLogs.find(({opt}) => opt?.auditCode === 'A018');
    expect(event.level).to.equal('warn');
    expect(event.opt.status).to.equal('fail');
    expect(event.opt.list.map(({reason, locations}) => [reason, locations.map(({id, path}) => [id, path])]))
      .to.deep.equal([
        ['Invalid DOI', [['a', 'aux.doi[1]']]],
        ['HTTP 404', [['a', 'aux.doi[0]'], ['b', 'aux.doi']]]
      ]);
  });
});
