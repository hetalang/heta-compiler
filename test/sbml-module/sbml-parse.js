/* global describe, it */
const { expect } = require('chai');
const { SBMLParse } = require('../../src/module-system/sbml-parse');

describe('SBML reaction modifiers', () => {
  it('preserves explicit modifier lists and leaves absent lists for inference', () => {
    const xml = `<sbml><model><listOfReactions>
      <reaction id="automatic"/>
      <reaction id="empty"><listOfModifiers/></reaction>
      <reaction id="manual"><listOfModifiers><modifierSpeciesReference species="E"/></listOfModifiers></reaction>
    </listOfReactions></model></sbml>`;
    const reactions = SBMLParse(xml).filter(({class: className}) => className === 'Reaction');
    expect(reactions.map(({id}) => id)).to.deep.equal(['automatic', 'empty', 'manual']);
    expect(reactions[0]).not.to.have.property('modifiers');
    expect(reactions[1].modifiers).to.deep.equal([]);
    expect(reactions[2].modifiers).to.deep.equal([{target: 'E'}]);
  });
});
const fs = require('fs');
const path = require('path');

const sbml0Text = fs.readFileSync(path.join(__dirname, 'sbml0.xml'), 'utf8');
const master = [
  // PART 1
  { expectation: '1 + 2 + 3' },
  { expectation: 'a + b + c' },
  { expectation: '1 - 2' },
  { expectation: 'a - b' },
  { expectation: '1 * 2 * 3' },
  { expectation: '1 / 2' },
  { expectation: '(-1)' },
  { expectation: '(-x)' },
  // PART 2
  { expectation: '1 + 2 + 3 + 4' }, // <= 1 + (2 + 3) + 4
  { expectation: '1 - (2 + 3)' },
  { expectation: '1 * (2 + 3)' },
  { expectation: '1 / (2 + 3)' },
  { expectation: '(-(2 + 3))' },
  { expectation: '1 + 2 + 3' }, // <= (1 + 2) + 3
  { expectation: '2 + 3 - 1' }, // <=  (2 + 3) - 1
  { expectation: '(2 + 3) * 1' },
  { expectation: '(2 + 3) / 1' },
  // PART 3
  { expectation: '1 + (-2) + (-3) + 4' }, // => 1 -2 -3 + 4 
  { expectation: '1 - (-2)' },
  { expectation: '(-2) - 1' }, // => -2 - 1
  { expectation: '(-(-2))' },
  { expectation: '1 * (-2)' },
  { expectation: '(-2) * 1' },
  { expectation: '1 / (-2)' },
  { expectation: '(-2) / 1' },
  // PART 4
  { expectation: '1 + 2 * 3 + 4' },
  { expectation: '2 * 3 + 4' },
  { expectation: '1 + 2 / 3' },
  { expectation: '2 / 3 + 1' },
  // PART 5
  { expectation: 'sin(a + 2 + 3)' },
  { expectation: 'pow(a + 2 + 3, 1 - 2)' },
  // PART 6
  { expectation: 'x / (2 * 3)' },
  { expectation: '1 + (-2)' },
  { expectation: 'x + (-y)' },
  // PART 7
  { expectation: '(a > 10 ? 666 : 0)'},
  { expectation: 'piecewise(666, a > 10, 777, a > 11, 0)'},
  { expectation: 'piecewise(666, a > 10, 777, a > 11)'}
];

describe('test sbmlParse() operators', () => {
  let res = SBMLParse(sbml0Text);
  //console.log(res)

  res.forEach((x, i) => {
    it('Expect: ' + master[i].expectation, () => {
      expect(x).to.have.nested.property('assignments.ode_', master[i].expectation);
    });
  });
});

const sbml1Text = fs.readFileSync(path.join(__dirname, 'sbml1.xml'), 'utf8');
describe('parse speciesType', () => {
  let res = SBMLParse(sbml1Text);
  // console.log(res);
  it('Should be of class "Component"', () => {
    expect(res[0]).to.have.property('class', 'Component');
  });
});

const sbml2Text = fs.readFileSync(path.join(__dirname, 'sbml2.xml'), 'utf8');
describe('parse units', () => {
  let res = SBMLParse(sbml2Text);

  it('Use units from UnitDef', () => {
    expect(res[6])
      .to.have.property('units').and
      .to.be.deep.equal([{ kind: 'second', exponent: 1, multiplier: 1 }]);
  });

  it('Use base units', () => {
    expect(res[7])
      .to.have.property('units').and
      .to.be.deep.equal([{ kind: 'second', exponent: 1, multiplier: 1 }]);
  });

  it('Use units that can be simplified', () => {
    expect(res[8])
      .to.have.property('units').and
      .to.be.deep.equal([
        { kind: 'item', exponent: 1, multiplier: 1 },
        { kind: 'item', exponent: -1, multiplier: 1000 }
      ]);
  });

  it('Check different units for Species', () => {
    expect(res[2])
      .to.have.property('units').and
      .to.be.deep.equal([
        { kind: 'mole', exponent: 1, multiplier: 1 },
        { kind: 'litre', exponent: -1, multiplier: 1 }
      ]);
    expect(res[3])
      .to.have.property('units').and
      .to.be.deep.equal([
        { kind: 'mole', exponent: 1, multiplier: 1 },
        { kind: 'litre', exponent: -1, multiplier: 1e-3 }
      ]);
    expect(res[4])
      .to.have.property('units').and
      .to.be.deep.equal([
        { kind: 'mole', exponent: 1, multiplier: 1e-6 },
        { kind: 'litre', exponent: -1, multiplier: 1 }
      ]);
    expect(res[5])
      .to.have.property('units').and
      .to.be.deep.equal([
        { kind: 'mole', exponent: 1, multiplier: 1e-6 },
        { kind: 'litre', exponent: -1, multiplier: 1e-3 }
      ]);

    expect(res[9])
      .to.have.property('units').and
      .to.be.deep.equal([
        { kind: 'dimensionless', exponent: 1, multiplier: 1 }
      ]);
    expect(res[10])
      .to.have.property('units').and
      .to.be.deep.equal([
        { kind: 'dimensionless', exponent: 1, multiplier: 1 }
      ]);
  });
});

describe('unsupported SBML special numbers', () => {
  it('rejects MathML infinity with an informative error', () => {
    const sbml = `<?xml version="1.0"?><sbml><model><listOfParameters><parameter id="x" constant="false"/><\/listOfParameters><listOfInitialAssignments><initialAssignment symbol="x"><math><infinity/><\/math><\/initialAssignment><\/listOfInitialAssignments><\/model><\/sbml>`;

    expect(() => SBMLParse(sbml))
      .to.throw('SBML MathML <infinity/> is not supported. Heta Compiler supports finite numeric values only.');
  });

  it('rejects MathML notanumber with an informative error', () => {
    const sbml = `<?xml version="1.0"?><sbml><model><listOfParameters><parameter id="x" constant="false"/><\/listOfParameters><listOfInitialAssignments><initialAssignment symbol="x"><math><notanumber/><\/math><\/initialAssignment><\/listOfInitialAssignments><\/model><\/sbml>`;

    expect(() => SBMLParse(sbml))
      .to.throw('SBML MathML <notanumber/> is not supported. Heta Compiler supports finite numeric values only.');
  });
});

describe('SBML continuous event triggers', () => {
  for (const operator of ['gt', 'geq']) {
    it(`converts ${operator} to a numeric trigger with useCSwitcher`, () => {
      const sbml = `<sbml><model>
        <listOfParameters><parameter id="x" value="0" constant="false"/></listOfParameters>
        <listOfEvents><event id="ev">
          <trigger><math><apply><${operator}/><ci>x</ci><cn>1</cn></apply></math></trigger>
          <listOfEventAssignments><eventAssignment variable="x"><math><cn>0</cn></math></eventAssignment></listOfEventAssignments>
        </event></listOfEvents>
      </model></sbml>`;
      const event = SBMLParse(sbml, { useCSwitcher: true }).find(x => x.id === 'ev');
      expect(event).to.include({ class: 'CSwitcher', trigger: 'x - 1' });
    });
  }
});

describe('SBML trigger initialValue', () => {
  for (const useCSwitcher of [false, true]) {
    it(`imports initialValue for ${useCSwitcher ? 'CSwitcher' : 'DSwitcher'}`, () => {
      const sbml = `<sbml><model><listOfEvents>
        <event id="initiallyFalse"><trigger initialValue="false"><math><apply><gt/><ci>x</ci><cn>1</cn></apply></math></trigger></event>
        <event id="initiallyTrue"><trigger initialValue="true"><math><apply><gt/><ci>x</ci><cn>1</cn></apply></math></trigger></event>
        <event id="unspecified"><trigger><math><apply><gt/><ci>x</ci><cn>1</cn></apply></math></trigger></event>
      </listOfEvents></model></sbml>`;
      const events = SBMLParse(sbml, { useCSwitcher });
      const className = useCSwitcher ? 'CSwitcher' : 'DSwitcher';
      expect(events.find(x => x.id === 'initiallyFalse')).to.include({ class: className, atStart: true });
      expect(events.find(x => x.id === 'initiallyTrue')).not.to.have.property('atStart');
      expect(events.find(x => x.id === 'unspecified')).not.to.have.property('atStart');
    });
  }
});
