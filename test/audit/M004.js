/* global describe, it */
const {expect} = require('chai');
const {Builder} = require('../../src');
const isolatedConfig = require('./isolated-config');

describe('M004 constant source methods', () => {
  it('uses the method at the configured path', () => {
    const builder = new Builder({importModule: {source: 'model.json', type: 'json'}}, () => JSON.stringify([
      {id: 'p', class: 'Const', num: 1, aux: {method: 'taken', source: {method: 'fitted'}}},
      {id: 'q', class: 'Const', num: 1, aux: {method: 'taken'}}
    ])).run();
    expect(builder.logger.hasErrors).to.equal(false);
    builder.audit(isolatedConfig({manualChecks: {M004: {enabled: true, options: {path: 'aux.source.method'}}}}));
    const event = builder.container.defaultLogs.find(({opt}) => opt?.auditCode === 'M004');
    expect(event.opt.list.map(({method, constants}) => [method, constants.map(({id}) => id)]))
      .to.deep.equal([['fitted', ['p']], [null, ['q']]]);
  });

  it('groups constants and includes the annotation evidence for review', () => {
    const source = [
      {id: 'p', aux: {method: 'taken', doi: ['10.1000/example']}},
      {id: 'q', aux: {method: 'taken'}},
      {id: 'r', notes: 'Based on a prior model.', aux: {method: 'assumed'}},
      {id: 'unknown', aux: {method: ' '}}
    ].map((item) => ({class: 'Const', num: 1, ...item}));
    const builder = new Builder({importModule: {source: 'model.json', type: 'json'}},
      () => JSON.stringify(source)).run();
    expect(builder.logger.hasErrors).to.equal(false);
    builder.audit(isolatedConfig({}));
    const event = builder.container.defaultLogs.find(({opt}) => opt?.auditCode === 'M004');
    expect(event.level).to.equal('info');
    expect(event.opt).to.have.property('status', 'manual');
    expect(event.opt.list.map(({method, count}) => [method, count])).to.deep.equal([
      ['taken', 2], ['assumed', 1], [null, 1]
    ]);
    expect(event.msg).to.include('nameless / taken (2): p, q')
      .and.to.include('10.1000/example')
      .and.to.include('Based on a prior model.')
      .and.to.include('nameless / No method (1): unknown');
  });
});
