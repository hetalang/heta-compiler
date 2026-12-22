/* global describe, it */
const { Reaction } = require('../../src/core/reaction');
const { Builder } = require('../../src');
const { convertExcelSync } = require('../../src/xlsx-connector');
const { expect } = require('chai');

describe('Unit tests for Reaction.', () => {
  it('infers bound species modifiers through rate dependencies and keeps them out of source exports', () => {
    const source = `
      cell @Compartment .= 1;
      S @Species {compartment: cell} .= 1;
      P @Species {compartment: cell} .= 0;
      enzyme @Species {compartment: cell} .= I;
      I @Species {compartment: cell} .= 1;
      rate @Record := enzyme + enzyme;
      automatic @Reaction {actors: S -> P} := S * rate + enzyme;
      manual @Reaction {actors: S -> P, modifiers: [I]} := S * rate;
      empty @Reaction {actors: S -> P, modifiers: []} := S * rate;
      reset @Reaction {actors: S -> P, modifiers: [I]} := S * rate;
      reset {modifiers: null};
    `;
    const declaration = {
      export: [{format: 'HetaCode'}, {format: 'SBML', version: 'L2V4'}, {format: 'Table', bookType: 'csv'}]
    };
    const outputs = {};
    const builder = new Builder(declaration, () => source, (file, content) => {
      outputs[file] = content.toString();
    }).run();
    expect(builder.container.hetaErrors()).to.deep.equal([]);
    const namespace = builder.container.namespaceStorage.get('nameless');
    const automatic = namespace.get('automatic');
    expect(automatic.modifiers.map(({target}) => target)).to.deep.equal(['enzyme']);
    expect(automatic.modifiers[0].targetObj).to.equal(namespace.get('enzyme'));
    expect(automatic.toQ()).not.to.have.property('modifiers');
    expect(automatic.clone().modifiers).to.deep.equal([]);
    expect(namespace.get('manual').modifiers.map(({target}) => target)).to.deep.equal(['I']);
    expect(namespace.get('empty').clone().toQ().modifiers).to.deep.equal([]);
    expect(namespace.get('reset').modifiers.map(({target}) => target)).to.deep.equal(['enzyme']);
    const heta = Object.values(outputs).find((output) => output.includes('automatic @Reaction'));
    expect(heta).to.match(/empty @Reaction[^\n]*modifiers: \[\]/);
    const rebuilt = new Builder({}, () => heta).run();
    expect(rebuilt.container.hetaErrors()).to.deep.equal([]);
    const rebuiltNamespace = rebuilt.container.namespaceStorage.get('nameless');
    expect(rebuiltNamespace.get('automatic').modifiers.map(({target}) => target)).to.deep.equal(['enzyme']);
    expect(rebuiltNamespace.get('empty').modifiers).to.deep.equal([]);
    const csv = Object.entries(outputs).find(([file]) => file.endsWith('.csv'))[1];
    const rows = convertExcelSync(Buffer.from(csv));
    expect(rows.find(({id}) => id === 'empty').modifiers).to.deep.equal([]);
    expect(rows.find(({id}) => id === 'automatic')).not.to.have.property('modifiers');
    const sbml = Object.values(outputs).find((output) => output.includes('<sbml'));
    const sbmlReactions = [...sbml.matchAll(/<reaction\b[^>]*\bid="([^"]+)"[^>]*>([\s\S]*?)<\/reaction>/g)];
    const modifiersFor = (id) => {
      const body = sbmlReactions.find(([, reactionId]) => reactionId === id)[2];
      return [...body.matchAll(/<modifierSpeciesReference species="([^"]+)"/g)].map(([, species]) => species);
    };
    expect(modifiersFor('automatic')).to.deep.equal(['enzyme']);
    expect(modifiersFor('manual')).to.deep.equal(['I']);
    expect(modifiersFor('empty')).to.deep.equal([]);
  });

  it('clears an explicit modifier override with null', () => {
    const reaction = new Reaction().merge({modifiers: ['enzyme']});
    reaction.merge({}).merge({modifiers: null});
    expect(reaction.modifiers).to.deep.equal([]);
    expect(reaction.toQ()).not.to.have.property('modifiers');
  });

  it('Check toQ.', () => {
    let simple = (new Reaction).merge({
      id: 'r1',
      class: 'Reaction',
      actors: [
        {target: 's1', stoichiometry: -1},
        {target: 's2', stoichiometry: 2}
      ],
      modifiers: [
        {target: 'm1'},
        {target: 'm2'},
        {target: 'm3'}
      ],
      assignments: { ode_: 'k1*s1' },
      units: 'umole/h'
    });

    expect(simple.toQ({useUnitsExpr: true})).to.be.deep.equal({
      class: 'Reaction',
      id: 'r1',
      actors: [
        {target: 's1', stoichiometry: -1},
        {target: 's2', stoichiometry: 2}
      ],
      modifiers: [
        {target: 'm1'},
        {target: 'm2'},
        {target: 'm3'}
      ],
      assignments: { ode_: 'k1 * s1' },
      units: 'umole/h'
    });
  });
});
