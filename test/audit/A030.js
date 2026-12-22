/* global describe, it */
const {expect} = require('chai');
const {Builder} = require('../../src');
const isolatedConfig = require('./isolated-config');
const config = require('../../src/audit/default-config.json').automaticChecks.A030;

function audit(reactions) {
  const source = `
    cell @Compartment .= 1;
    S @Species {compartment: cell} .= 1;
    P @Species {compartment: cell} .= 0;
    enzyme @Species {compartment: cell} .= 1;
    inhibitor @Species {compartment: cell} .= 1;
    rate @Record := enzyme + enzyme;
    ${reactions}
  `;
  const builder = new Builder({}, () => source).run();
  expect(builder.container.hetaErrors()).to.be.empty;
  builder.audit(isolatedConfig({automaticChecks: {A030: config}}));
  const event = builder.container.defaultLogs.find(({opt}) => opt?.auditCode === 'A030');
  return {builder, event};
}

describe('A030 explicit reaction modifiers', () => {
  it('reports both differences and preserves the explicit lists', () => {
    const {builder, event} = audit(`
      manual @Reaction {actors: S -> P, modifiers: [inhibitor]} := S * rate;
      empty @Reaction {actors: S -> P, modifiers: []} := S * rate;
    `);
    expect(event.level).to.equal('info');
    expect(event.opt.status).to.equal('fail');
    expect(event.opt.list).to.deep.equal([
      {space: 'nameless', id: 'manual', path: 'modifiers', missing: ['enzyme'], declaredOnly: ['inhibitor']},
      {space: 'nameless', id: 'empty', path: 'modifiers', missing: ['enzyme'], declaredOnly: []}
    ]);
    expect(event.opt.details).to.include('nameless / manual: Declared only: inhibitor.');
    const namespace = builder.container.namespaceStorage.get('nameless');
    expect(namespace.get('manual').modifiers.map(({target}) => target)).to.deep.equal(['inhibitor']);
    expect(namespace.get('empty').modifiers).to.be.empty;
  });

  it('accepts equal sets and skips comparisons without an explicit list or a rate', () => {
    const {event} = audit(`
      equal @Reaction {actors: S -> P, modifiers: [inhibitor, enzyme]} := S * rate + inhibitor;
      automatic @Reaction {actors: S -> P} := S * rate;
      noRate @Reaction {actors: S -> P, modifiers: [inhibitor]} .= 1;
    `);
    expect(event.opt).to.include({status: 'pass', summary: ''});
    expect(event.opt.list).to.be.empty;
  });
});
