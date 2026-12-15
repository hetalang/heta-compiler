/* global describe, it */
const {expect} = require('chai');
const {Builder} = require('../../src');
const isolatedConfig = require('./isolated-config');

describe('P002 registered audit rules', () => {
  for (const severity of ['info', 'warn', 'error', 'ignore']) {
    it(`applies severity "${severity}" to unknown rule IDs`, () => {
      const builder = new Builder({id: 'example'}).audit(isolatedConfig({
        preflightChecks: {
          P002: {severity, options: {}},
          P999: {severity: 'warn', options: {}}
        },
        automaticChecks: {A002: {severity: 'error', options: {paths: ['id']}}}
      }));
      const logs = builder.container.defaultLogs;
      const result = logs.find(({opt}) => opt?.auditCode === 'P002');
      expect(result.level).to.equal(severity === 'ignore' ? 'info' : severity);
      expect(result.opt.status).to.equal(severity === 'ignore' ? 'skipped' : 'fail');
      expect(result.opt.list).to.deep.equal(severity === 'ignore' ? [] : [
        {checkId: 'P999', path: 'preflightChecks.P999'}
      ]);
      expect(logs.some(({opt}) => opt?.auditCode === 'P999')).to.equal(false);
      expect(logs.find(({opt}) => opt?.auditCode === 'A002').opt.status).to.equal('pass');
      expect(builder.logger.hasErrors).to.equal(severity === 'error');
    });
  }
});
