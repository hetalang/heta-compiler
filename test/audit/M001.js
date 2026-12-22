/* global describe, it */
const {expect} = require('chai');
const {Builder} = require('../../src');
const isolatedConfig = require('./isolated-config');

function audit(override) {
  const source = [
    {action: 'setNS', space: 'other'},
    {action: 'setNS', space: 'template', type: 'abstract'},
    {id: 'cell', class: 'Compartment', title: 'Cell', assignments: {start_: 1}},
    {id: 'cell', space: 'other', class: 'Compartment', assignments: {start_: 1}},
    {id: 'empty', space: 'template', class: 'Compartment', assignments: {start_: 1}},
    {id: 'drug', title: 'Drug', class: 'Species', compartment: 'cell', assignments: {start_: 1}}
  ];
  const builder = new Builder({importModule: {source: 'model.json', type: 'json'}},
    () => JSON.stringify(source)).run();
  expect(builder.logger.hasErrors).to.equal(false);
  builder.audit(isolatedConfig({manualChecks: {M001: override}}));
  return builder.container.defaultLogs.find(({opt}) => opt?.auditCode === 'M001');
}

describe('M001 species grouped by compartment', () => {
  it('reports the configured questions and keeps empty compartments in separate namespaces', () => {
    const questions = ['Is the drug in the expected compartment?'];
    const event = audit({enabled: true, description: 'Review species', questions});
    expect(event.level).to.equal('info');
    expect(event.msg).to.include('[M001] Review species: MANUAL').and.to.include(questions[0]);
    expect(event.msg.split('\n').slice(-2)).to.deep.equal([
      'nameless / cell (1): drug',
      'other / cell (0): —'
    ]);
    expect(event.opt.questions).to.deep.equal(questions);
    expect(event.opt).to.have.property('status', 'manual');
    expect(event.opt.list).to.deep.equal([
      {space: 'nameless', compartment: 'cell', title: 'Cell', count: 1, species: [{id: 'drug', title: 'Drug'}]},
      {space: 'other', compartment: 'cell', title: undefined, count: 0, species: []}
    ]);
  });

  it('honors an explicit disabled setting', () => {
    expect(audit({enabled: false})).to.equal(undefined);
  });
});
