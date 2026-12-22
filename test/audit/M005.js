/* global describe, it */
const {expect} = require('chai');
const {Builder} = require('../../src');
const isolatedConfig = require('./isolated-config');

describe('M005 model units summary', () => {
  it('groups units when unitsCheck is off and keeps species quantity and compartment', () => {
    const source = [
      {id: 'cell', class: 'Compartment', assignments: {start_: 1}, units: 'litre'},
      {id: 'S', class: 'Species', compartment: 'cell', assignments: {start_: 1}, units: '(1e-9mole)/litre'},
      {id: 'P', class: 'Species', compartment: 'cell', assignments: {start_: 1}, units: '(1e-9mole)/litre'},
      {id: 'Q', class: 'Species', compartment: 'cell', assignments: {start_: 1}, units: '(1e-6mole)/litre'},
      {id: 'total', class: 'Species', compartment: 'cell', assignments: {start_: 1}, units: 'mole', isAmount: true},
      {id: 'fraction', class: 'Const', num: 1, units: 1},
      {id: 'Km', class: 'Const', num: 1}
    ];
    const builder = new Builder({options: {unitsCheck: false}, importModule: {source: 'model.json', type: 'json'}},
      () => JSON.stringify(source)).run();
    expect(builder.logger.hasErrors).to.equal(false);
    builder.audit(isolatedConfig({}));
    const event = builder.container.defaultLogs.find(({opt}) => opt?.auditCode === 'M005');
    expect(event.level).to.equal('info');
    expect(event.opt).to.have.property('status', 'manual');
    expect(event.opt.list.filter(({className}) => className === 'Species').map(({quantity, count}) => [quantity, count]))
      .to.deep.equal([['concentration', 2], ['concentration', 1], ['amount', 1]]);
    expect(event.opt.list.find(({count}) => count === 2).components).to.deep.equal([
      {id: 'S', compartment: 'cell'}, {id: 'P', compartment: 'cell'}
    ]);
    expect(event.msg).to.include('nameless / Const / dimensionless (1): fraction')
      .and.to.include('nameless / Const / no units (1): Km');
  });
});
