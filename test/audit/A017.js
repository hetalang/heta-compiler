/* global describe, it */
const { expect } = require('chai');
const isolatedConfig = require('./isolated-config');
const { Builder } = require('../../src');

function audit(reaction, extra = []) {
  const source = [
    ...['cyt', 'ext', 'other'].map((id) => ({id, class: 'Compartment', assignments: {start_: 1}})),
    ...Object.entries({A: 'cyt', B: 'ext', M: 'other', N: 'ext'})
      .map(([id, compartment]) => ({id, class: 'Species', compartment, assignments: {start_: 1}})),
    {id: 'R', class: 'Reaction', assignments: {ode_: 1}, ...reaction},
    ...extra
  ];
  const builder = new Builder({importModule: {source: 'model.json', type: 'json'}},
    () => JSON.stringify(source)).run();
  expect(builder.container.hetaErrors()).to.be.empty;
  builder.audit(isolatedConfig({
    id: 'audit',
    preflightChecks: {builderVersion: '*', unknownChecks: 'warn'},
    automaticChecks: {A017: {description: 'Reaction modifier compartments', severity: 'warn', options: {}}},
    manualChecks: {}
  }));
  return builder.container.defaultLogs.find(({opt}) => opt?.auditCode === 'A017');
}

describe('A017 reaction modifier compartments', () => {
  it('accepts a modifier in a product compartment and reports one outside the reaction', () => {
    const event = audit({actors: 'A => B', modifiers: ['N', 'M']});
    expect(event.level).to.equal('warn');
    expect(event.opt.status).to.equal('fail');
    expect(event.opt.list).to.have.lengthOf(1);
    expect(event.opt.list[0]).to.include({id: 'R', modifier: 'M', compartment: 'other', path: 'modifiers[1]'});
    expect(event.opt.list[0].allowedCompartments).to.deep.equal(['cyt', 'ext']);
  });

  it('also accepts the explicit reaction compartment', () => {
    const event = audit({actors: 'A => B', modifiers: ['M'], compartment: 'other'});
    expect(event.opt.status).to.equal('pass');
  });

  it('reports skipped when no compartments are available for comparison', () => {
    const event = audit({modifiers: ['M']});
    expect(event.opt.status).to.equal('skipped');
    expect(event.opt.skipped).to.deep.equal([{space: 'nameless', id: 'R'}]);
  });

  it('keeps PASS on one line when another reaction is skipped', () => {
    const event = audit({actors: 'A => B', modifiers: ['N']}, [
      {id: 'skipped', class: 'Reaction', assignments: {ode_: 1}, modifiers: ['N']}
    ]);
    expect(event.msg).to.equal('[A017] Reaction modifier compartments: PASS');
    expect(event.opt).to.include({status: 'pass', summary: ''});
    expect(event.opt.skipped).to.deep.equal([{space: 'nameless', id: 'skipped'}]);
  });
});
