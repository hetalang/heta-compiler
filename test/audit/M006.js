/* global describe, it */
const {expect} = require('chai');
const {Builder} = require('../../src');
const isolatedConfig = require('./isolated-config');

describe('M006 model structure summary', () => {
  it('lists concrete and abstract namespaces and groups IDs by exact class', () => {
    const source = [
      {action: 'setNS', space: 'template', type: 'abstract'},
      {id: 'p', class: 'Const', num: 1},
      {id: 'cell', class: 'Compartment', assignments: {start_: 1}},
      {id: 'p', space: 'template', class: 'Const', num: 2}
    ];
    const builder = new Builder({importModule: {source: 'model.json', type: 'json'}},
      () => JSON.stringify(source)).run();
    expect(builder.logger.hasErrors).to.equal(false);
    builder.audit(isolatedConfig({}));
    const event = builder.container.defaultLogs.find(({opt}) => opt?.auditCode === 'M006');
    expect(event.level).to.equal('info');
    expect(event.opt).to.have.property('status', 'manual');
    expect(event.opt.list).to.deep.equal([
      {space: 'nameless', type: 'concrete', count: 3, classes: [
        {className: 'TimeScale', count: 1, ids: ['t']},
        {className: 'Const', count: 1, ids: ['p']},
        {className: 'Compartment', count: 1, ids: ['cell']}
      ]},
      {space: 'template', type: 'abstract', count: 2, classes: [
        {className: 'TimeScale', count: 1, ids: ['t']},
        {className: 'Const', count: 1, ids: ['p']}
      ]}
    ]);
    expect(event.msg).to.include('template [abstract] (2)\n  TimeScale (1): t\n  Const (1): p');
  });
});
