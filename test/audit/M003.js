/* global describe, it */
const {expect} = require('chai');
const {Builder} = require('../../src');
const isolatedConfig = require('./isolated-config');

describe('M003 reaction rate dependency chains', () => {
  it('reports direct and indirect rate dependencies and includes reactions without dependencies', () => {
    const source = [
      {id: 'cell', class: 'Compartment', assignments: {start_: 1}},
      {id: 'S', class: 'Species', compartment: 'cell', assignments: {start_: 'initial'}},
      ...['initial', 'Km', 'Vmax'].map((id) => ({id, class: 'Const', num: 1})),
      {id: 'activity', class: 'Record', assignments: {ode_: 'S / Km'}},
      {id: 'R1', class: 'Reaction', assignments: {ode_: 'activity * Vmax'}},
      {id: 'R2', class: 'Reaction', assignments: {ode_: 1}}
    ];
    const builder = new Builder({importModule: {source: 'model.json', type: 'json'}},
      () => JSON.stringify(source)).run();
    expect(builder.logger.hasErrors).to.equal(false);
    builder.audit(isolatedConfig({}));
    const event = builder.container.defaultLogs.find(({opt}) => opt?.auditCode === 'M003');
    expect(event.msg.split('\n').slice(-2)).to.deep.equal([
      'nameless / R1 (depth 2): activity → S, activity → Km, Vmax',
      'nameless / R2: No Species or Const dependencies.'
    ]);
    expect(event.opt.list[0]).to.deep.include({
      path: 'assignments.ode_', depth: 2,
      chains: [['R1', 'activity', 'S'], ['R1', 'activity', 'Km'], ['R1', 'Vmax']]
    });
  });
});
