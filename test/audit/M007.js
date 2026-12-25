/* global describe, it */
const {expect} = require('chai');
const {Builder} = require('../../src');
const isolatedConfig = require('./isolated-config');

describe('M007 stoichiometric conservation laws', () => {
  it('reports exact independent laws by concrete namespace', () => {
    const source = `
V @Compartment .= 2;
X @Species {compartment: V, isAmount: false} .= 1;
A @Species {compartment: V, isAmount: false} .= 1;
B @Species {compartment: V, isAmount: false} .= 1;
Boundary @Record {boundary: true} .= 1;
Rule @Record := 1;
move @Process {actors: [
  {target: X, stoichiometry: -0.3},
  {target: A, stoichiometry: 0.1},
  {target: A, stoichiometry: 0.2},
  {target: Boundary, stoichiometry: -1},
  {target: Rule, stoichiometry: -1}
]} := X;
transfer @Process {actors: A => 2 * B} := A;
dose @TimeSwitcher {start: 1};
A [dose]= A + 1;
#setNS {space: open};
open::Y @Record .= 1;
open::sink @Process {actors: Y => } := Y;
`;
    const builder = new Builder({importModule: {source: 'index.heta', type: 'heta'}}, () => source).run();
    expect(builder.container.hetaErrors()).to.be.empty;
    builder.audit(isolatedConfig({}));
    const {opt} = builder.container.defaultLogs.find(({opt}) => opt?.auditCode === 'M007');
    expect(opt.status).to.equal('manual');
    expect(opt.list).to.deep.equal([
      {space: 'nameless', laws: [{
        expression: '2 * X * V + 2 * A * V + B * V = const',
        terms: [
          {id: 'X', compartment: 'V', coefficient: '2'},
          {id: 'A', compartment: 'V', coefficient: '2'},
          {id: 'B', compartment: 'V', coefficient: '1'}
        ]
      }]},
      {space: 'open', laws: []}
    ]);
    expect(opt.details).to.include('between events');
    expect(opt.details).to.include('open:\n  No linear conservation laws found.');
  });

  it('distinguishes reaction amounts from process rates in different volumes', () => {
    const source = `
V1 @Compartment .= 2;
V2 @Compartment .= 3;
A @Species {compartment: V1, isAmount: false} .= 1;
B @Species {compartment: V2, isAmount: false} .= 1;
C @Species {compartment: V1, isAmount: false} .= 1;
D @Species {compartment: V2, isAmount: false} .= 1;
reaction @Reaction {actors: A => B} := A;
process @Process {actors: C => D} := C;
`;
    const builder = new Builder({importModule: {source: 'index.heta', type: 'heta'}}, () => source).run();
    expect(builder.container.hetaErrors()).to.be.empty;
    builder.audit(isolatedConfig({}));
    const {opt} = builder.container.defaultLogs.find(({opt}) => opt?.auditCode === 'M007');
    expect(opt.list[0].laws.map(({expression}) => expression)).to.deep.equal(['A * V1 + B * V2 = const']);
  });
});
