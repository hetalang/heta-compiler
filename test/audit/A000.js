/* global describe, it */
const {expect} = require('chai');
const {Builder} = require('../../src');
const checkA000 = require('../../src/audit/A000');
const isolatedConfig = require('./isolated-config');
const config = require('../../src/audit/default-config.json').automaticChecks.A000;

describe('A000 build errors', () => {
  it('passes when the build log contains warnings but no errors', () => {
    const builder = new Builder({});
    builder.logger.warn('Build warning.');
    builder.audit(isolatedConfig({automaticChecks: {A000: config}}));
    const event = builder.container.defaultLogs.find(({opt}) => opt?.auditCode === 'A000');
    expect(event).to.include({level: 'info', msg: '[A000] Build must complete without errors: PASS'});
    expect(event.opt.list).to.deep.equal([]);
  });

  it('reports the build errors when invoked with a failed build', () => {
    const builder = new Builder({});
    builder.logger.error('Build error.', {diagnosticCode: 'INVALID_PROPERTY'});
    checkA000(builder, config, {buildErrors: builder.container.hetaErrors()});
    const event = builder.container.defaultLogs.find(({opt}) => opt?.auditCode === 'A000');
    expect(event.level).to.equal('error');
    expect(event.opt.status).to.equal('fail');
    expect(event.opt.list).to.deep.equal([{diagnosticCode: 'INVALID_PROPERTY', message: 'Build error.'}]);
  });
});
