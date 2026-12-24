/* global describe, it */
const { expect } = require('chai');
const isolatedConfig = require('./isolated-config');
const childProcess = require('node:child_process');
const { Builder } = require('../../src');

describe('A019 PMID identifiers', () => {
  it('resolves numeric and string identifiers once and rejects links', () => {
    const source = [{id: 'p', class: 'Const', num: 1, aux: {
      pmid: [16381840, '16381840', 'https://pubmed.ncbi.nlm.nih.gov/16381840/', 'PMID: 16381840', 0]
    }}];
    const builder = new Builder({importModule: {source: 'model.json', type: 'json'}},
      () => JSON.stringify(source)).run();
    const originalSpawnSync = childProcess.spawnSync;
    childProcess.spawnSync = (command, args) => {
      expect(command).to.equal('curl');
      expect(args[args.indexOf('--url') + 1]).to.equal('https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esummary.fcgi?db=pubmed&retmode=json&id=16381840');
      expect(args[args.indexOf('--max-time') + 1]).to.equal('5');
      return {status: 0, stdout: '{"result":{}}\n200'};
    };
    try {
      builder.audit(isolatedConfig({
        id: 'audit',
        automaticChecks: {A019: {description: 'Resolvable PMID', severity: 'warn', options: {path: 'aux.pmid'}}},
        manualChecks: {}
      }));
    } finally {
      childProcess.spawnSync = originalSpawnSync;
    }
    const event = builder.container.defaultLogs.find(({opt}) => opt?.auditCode === 'A019');
    expect(event.level).to.equal('warn');
    expect(event.opt.status).to.equal('fail');
    expect(event.opt.list.map(({reason, locations}) => [reason, locations.map(({path}) => path)]))
      .to.deep.equal([
        ['Invalid PMID', ['aux.pmid[2]']],
        ['Invalid PMID', ['aux.pmid[3]']],
        ['Invalid PMID', ['aux.pmid[4]']],
        ['PubMed did not return a record for this PMID', ['aux.pmid[0]', 'aux.pmid[1]']]
      ]);
  });
});
