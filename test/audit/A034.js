/* global describe, it */
const { expect } = require('chai');
const isolatedConfig = require('./isolated-config');
const { Builder } = require('../../src');

describe('A034 processes affect model components', () => {
  it('requires a nonzero net effect on a dynamic component', () => {
    const source = [
      {id: 'cell', class: 'Compartment', assignments: {start_: 1}},
      {id: 'S', class: 'Species', compartment: 'cell', assignments: {start_: 1}},
      {id: 'B', class: 'Species', compartment: 'cell', boundary: true, assignments: {start_: 1}},
      {id: 'rule', class: 'Record', assignments: {ode_: 1}},
      {id: 'empty', class: 'Reaction', modifiers: ['S']},
      {id: 'cancels', class: 'Reaction', actors: 'S => S'},
      {id: 'boundaryOnly', class: 'Reaction', actors: [{target: 'B', stoichiometry: 1}]},
      {id: 'ruleOnly', class: 'Process', actors: [{target: 'rule', stoichiometry: 1}]},
      {id: 'zero', class: 'Process', actors: [{target: 'S', stoichiometry: 0}]},
      {id: 'effective', class: 'Reaction', actors: 'B => S'}
    ];
    for (const item of source) {
      if (item.class === 'Reaction' || item.class === 'Process') item.assignments = {ode_: 1};
    }
    const builder = new Builder({importModule: {source: 'model.json', type: 'json'}},
      () => JSON.stringify(source)).run();
    expect(builder.container.hetaErrors()).to.be.empty;
    expect(builder.container.defaultLogs.filter(({level, opt}) => level === 'warn' && opt?.id === 'empty'))
      .to.be.empty;
    builder.audit(isolatedConfig({
      id: 'audit',
      preflightChecks: {builderVersion: '*', unknownChecks: 'warn'},
      automaticChecks: {A034: {description: 'Processes affect model components', severity: 'warn', options: {}}},
      manualChecks: {}
    }));
    const event = builder.container.defaultLogs.find(({opt}) => opt?.auditCode === 'A034');
    expect(event.level).to.equal('warn');
    expect(event.opt.status).to.equal('fail');
    expect(event.opt.list.map(({id}) => id)).to.deep.equal(['empty', 'cancels', 'boundaryOnly', 'ruleOnly', 'zero']);
    expect(event.opt.list[0]).to.deep.include({id: 'empty', reason: 'No actors are declared.'});
  });
});
