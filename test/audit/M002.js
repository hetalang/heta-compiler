/* global describe, it */
const {expect} = require('chai');
const {Builder} = require('../../src');
const isolatedConfig = require('./isolated-config');

describe('M002 reaction modifiers', () => {
  it('shows all reactions with participant and modifier compartments', () => {
    const source = [
      {action: 'setNS', space: 'template', type: 'abstract'},
      ...['ext', 'cyt', 'membrane'].map((id) => ({id, class: 'Compartment', assignments: {start_: 1}})),
      ...Object.entries({S_ext: 'ext', S_cyt: 'cyt', carrier: 'membrane', ATP: 'cyt'})
        .map(([id, compartment]) => ({id, compartment, class: 'Species', assignments: {start_: 1}})),
      {id: 'transport', class: 'Reaction', actors: 'S_ext => S_cyt', compartment: 'membrane',
        modifiers: ['carrier'], assignments: {ode_: 'ATP'}},
      {id: 'other', class: 'Reaction', actors: 'S_ext => S_cyt', assignments: {ode_: 'ATP'}},
      {id: 'example', space: 'template', class: 'Reaction', reversible: true, assignments: {ode_: 1}}
    ];
    const builder = new Builder({importModule: {source: 'model.json', type: 'json'}},
      () => JSON.stringify(source)).run();
    expect(builder.logger.hasErrors).to.equal(false);
    builder.audit(isolatedConfig({}));
    const event = builder.container.defaultLogs.find(({opt}) => opt?.auditCode === 'M002');
    expect(event.msg.split('\n').slice(-6)).to.deep.equal([
      'nameless / transport [membrane]: S_ext [ext] → S_cyt [cyt]',
      '  modifiers: carrier [membrane]',
      'nameless / other: S_ext [ext] → S_cyt [cyt]',
      '  modifiers: ATP [cyt]',
      'template / example: — ↔ —',
      '  modifiers: —'
    ]);
    expect(event.opt.list.map(({id, modifiers}) => ({id, modifiers}))).to.deep.equal([
      {id: 'transport', modifiers: [{id: 'carrier', compartment: 'membrane'}]},
      {id: 'other', modifiers: [{id: 'ATP', compartment: 'cyt'}]},
      {id: 'example', modifiers: []}
    ]);
  });
});
