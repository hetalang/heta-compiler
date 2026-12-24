/* global describe, it */
const {expect} = require('chai');
const childProcess = require('node:child_process');
const checkUrlsSync = require('../../src/audit/check-urls-sync');
const isolatedConfig = require('./isolated-config');
const {Builder} = require('../../src');

describe('URL audit checks', () => {
  it('skips each network check when curl is missing and retains invalid identifiers', () => {
    const source = [{id: 'a', class: 'Const', num: 1, notes: 'https://example.test/',
      aux: {doi: ['invalid', '10.1234/abc'], pmid: ['invalid', '16381840']}}];
    const builder = new Builder({importModule: {source: 'model.json', type: 'json'}},
      () => JSON.stringify(source)).run();
    const original = childProcess.spawnSync;
    childProcess.spawnSync = () => ({error: Object.assign(new Error('missing curl'), {code: 'ENOENT'})});
    try {
      builder.audit(isolatedConfig({id: 'audit', automaticChecks: {
        A011: {severity: 'error', options: {paths: ['notes']}},
        A018: {severity: 'error', options: {path: 'aux.doi'}},
        A019: {severity: 'error', options: {path: 'aux.pmid'}}
      }, manualChecks: {}}));
    } finally {
      childProcess.spawnSync = original;
    }
    for (const code of ['A011', 'A018', 'A019']) {
      const event = builder.container.defaultLogs.find(({opt}) => opt?.auditCode === code);
      expect(event.opt.status).to.equal('skipped');
      expect(event.level).to.equal('warn');
      expect(event.opt.summary).to.include('curl is not available');
      if (code !== 'A011') expect(event.opt.list).to.have.lengthOf(1);
    }
  });

  it('reports timeout, HTTP errors, and validates PubMed responses', () => {
    const original = childProcess.spawnSync;
    const responses = [
      {status: 28, stderr: 'timed out'},
      {status: 0, stdout: '\n404'},
      {status: 0, stdout: '{"result":{"123":{"uid":"123"}}}\n200'},
      {status: 0, stdout: '{"result":{}}\n200'}
    ];
    childProcess.spawnSync = () => responses.shift();
    try {
      expect(checkUrlsSync(['https://example.test/a', 'https://example.test/b'], 100, 'A011'))
        .to.deep.equal([['https://example.test/a', 'Request timed out'], ['https://example.test/b', 'HTTP 404']]);
      expect(checkUrlsSync(['https://example.test/?id=123', 'https://example.test/?id=456'], 100, 'A019', true))
        .to.deep.equal([['https://example.test/?id=456', 'PubMed did not return a record for this PMID']]);
    } finally {
      childProcess.spawnSync = original;
    }
  });

  it('preserves the cause of process launch errors', () => {
    const original = childProcess.spawnSync;
    childProcess.spawnSync = () => ({error: Object.assign(new Error('access denied'), {code: 'EACCES'})});
    try {
      expect(() => checkUrlsSync(['https://example.test/'], 5000, 'A011'))
        .to.throw('A011 could not check URLs: access denied')
        .with.property('opt').that.includes({diagnosticCode: 'AUDIT_URL_CHECK_FAILED', auditCode: 'A011'});
    } finally {
      childProcess.spawnSync = original;
    }
  });
});
