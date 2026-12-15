/* global describe, it */
const { expect } = require('chai');
const isolatedConfig = require('./isolated-config');
const { Builder } = require('../../src');

function audit(source) {
  const builder = new Builder({importModule: {source: 'model.json', type: 'json'}},
    () => JSON.stringify(source)).run();
  expect(builder.container.hetaErrors()).to.be.empty;
  builder.audit(isolatedConfig({
    id: 'audit',
    preflightChecks: {builderVersion: '*', unknownChecks: 'warn'},
    automaticChecks: {A028: {description: 'Species participate in reactions', severity: 'warn', options: {}}},
    manualChecks: {}
  }));
  return builder.container.defaultLogs.find(({opt}) => opt?.auditCode === 'A028');
}

function species(id, space) {
  return {id, space, class: 'Species', compartment: 'cell', assignments: {start_: 1}};
}

describe('A028 species participation in reactions', () => {
  it('counts reactants, products and modifiers within their own concrete namespace', () => {
    const event = audit([
      {action: 'setNS', space: 'other'},
      {action: 'setNS', space: 'template', type: 'abstract'},
      {id: 'cell', class: 'Compartment', assignments: {start_: 1}},
      {id: 'cell', space: 'other', class: 'Compartment', assignments: {start_: 1}},
      ...['A', 'B', 'M', 'unused', 'zero'].map((id) => species(id)),
      species('A', 'other'),
      species('unusedTemplate', 'template'),
      {id: 'R', class: 'Reaction', assignments: {ode_: 'unused'},
        actors: [
          {target: 'A', stoichiometry: -1},
          {target: 'B', stoichiometry: 1},
          {target: 'zero', stoichiometry: 0}
        ],
        modifiers: ['M']}
    ]);
    expect(event.level).to.equal('warn');
    expect(event.opt.status).to.equal('fail');
    expect(event.opt.list).to.deep.equal([
      {space: 'nameless', id: 'unused'},
      {space: 'nameless', id: 'zero'},
      {space: 'other', id: 'A'}
    ]);
  });

  it('passes when all species participate', () => {
    const event = audit([
      {id: 'cell', class: 'Compartment', assignments: {start_: 1}},
      species('A'), species('B'),
      {id: 'R', class: 'Reaction', actors: 'A => B', assignments: {ode_: 1}}
    ]);
    expect(event.level).to.equal('info');
    expect(event.opt.status).to.equal('pass');
  });
});
