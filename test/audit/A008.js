/* global describe, it */
const { expect } = require('chai');
const isolatedConfig = require('./isolated-config');
const { Builder } = require('../../src');
const HetaLevelError = require('../../src/heta-level-error');

const config = {
  id: 'audit',
  automaticChecks: {A008: {description: 'Model time units must be explicitly defined', severity: 'warn', options: {}}},
  manualChecks: {}
};

function audit(builder, severity = 'warn') {
  builder.audit(isolatedConfig({...config, automaticChecks: {A008: {...config.automaticChecks.A008, severity}}}));
  return builder.container.defaultLogs.filter((event) => event.opt?.auditCode === 'A008').at(-1);
}

function build(unitsCheck, source) {
  return new Builder({options: {unitsCheck}, importModule: {source: 'model.json', type: 'json'}}, () => source).run();
}

describe('A008 explicit time units', () => {
  it('reports compiler diagnostics for all affected time scales', () => {
    const builder = build(true, '[{"id":"extraTime","class":"TimeScale","slope":1,"intercept":0}]');
    const event = audit(builder, 'error');
    expect(event.level).to.equal('error');
    expect(event.opt.status).to.equal('fail');
    expect(event.msg.split('\n')[0]).to.match(/: FAIL$/);
    expect(event.opt.list).to.deep.include.members([
      {space: 'nameless', id: 't', path: 'units'},
      {space: 'nameless', id: 'extraTime', path: 'units'}
    ]);
    expect(event.opt.summary).to.include('nameless / extraTime');
  });

  it('passes when the executed unit check found no missing time units', () => {
    const builder = build(true, '[{"id":"t","action":"update","units":"second"}]');
    const event = audit(builder, 'error');
    expect(event.level).to.equal('info');
    expect(event.opt).to.include({status: 'pass', summary: ''});
    expect(event.msg).to.match(/: PASS$/);
    expect(event.opt.list).to.deep.equal([]);
  });

  for (const level of ['info', 'warn', 'error']) {
    it(`reports skipped at ${level} level when unit checking is disabled`, () => {
      const builder = build(false, '[]');
      const event = audit(builder, level);
      expect(event.level).to.equal(level);
      expect(event.opt.status).to.equal('skipped');
      expect(event.msg.split('\n')[0]).to.match(/: SKIPPED$/);
      expect(event.opt.summary).to.include('unitsCheck is disabled');
      expect(builder.logger.hasErrors).to.equal(level === 'error');
    });
  }

  it('rejects unknown rule options and skips ignored rules', () => {
    expect(() => build(false, '[]').audit(isolatedConfig({...config, automaticChecks: {A008: {severity: 'info', options: {extra: true}}}})))
      .to.throw(HetaLevelError).with.property('opt').that.includes({diagnosticCode: 'AUDIT_CHECK_INVALID_OPTIONS', auditCode: 'A008'});
    const builder = build(false, '[]').audit(isolatedConfig({...config, automaticChecks: {A008: {severity: 'ignore', options: {extra: true}}}}));
    expect(builder.container.defaultLogs.find((event) => event.opt?.auditCode === 'A008')?.opt.status)
      .to.equal('skipped');
  });
});
