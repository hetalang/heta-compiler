/* global describe, it */
const {expect} = require('chai');
const {Builder} = require('../../src');
const isolatedConfig = require('./isolated-config');

describe('M008 structurally blocked flux directions', () => {
  it('distinguishes blocked net fluxes and blocked directions using declared reversibility', () => {
    const source = `
V @Compartment .= 1;
A @Species {compartment: V} .= 1;
B @Species {compartment: V} .= 1;
C @Species {compartment: V} .= 1;
D @Species {compartment: V} .= 1;
Stock @Species {compartment: V} .= 1;
F @Species {compartment: V} .= 1;
G @Species {compartment: V} .= 1;
H @Species {compartment: V} .= 1;
reservoir @Species {compartment: V, boundary: true} .= 1;
inlet @Reaction {actors: reservoir => A} := -1;
transfer @Reaction {actors: A <=> B} := 0;
outlet @Reaction {actors: B => } := 1;
isolated @Reaction {actors: C <=> D} := 1;
drain @Reaction {actors: Stock => } := 1;
ordinary @Reaction {actors: F => G} := 1;
overridden @Reaction {actors: F => G, reversible: true} := 1;
defaultReverse @Reaction {actors: [{target: H, stoichiometry: 1}]} := 1;
feed @Reaction {actors: => H} := 1;
`;
    const builder = new Builder({importModule: {source: 'index.heta', type: 'heta'}}, () => source).run();
    expect(builder.container.hetaErrors()).to.be.empty;
    builder.audit(isolatedConfig({manualChecks: {
      M008: {description: 'Flux directions', enabled: true, questions: ['Is a blocked flux expected?']}
    }}));
    const event = builder.container.defaultLogs.find(({opt}) => opt?.auditCode === 'M008');
    expect(event.level).to.equal('info');
    expect(event.opt.status).to.equal('manual');
    expect(event.opt.questions).to.deep.equal(['Is a blocked flux expected?']);
    expect(event.opt.list.map(({id, blocked, blockedDirections}) => [id, blocked, blockedDirections])).to.deep.equal([
      ['transfer', false, ['reverse']],
      ['isolated', true, ['forward', 'reverse']],
      ['drain', true, ['forward']],
      ['overridden', false, ['forward']],
      ['defaultReverse', false, ['forward']]
    ]);
  });
});
