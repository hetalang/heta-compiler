/* global describe, it*/
const { expect } = require('chai');
const { Container } = require('../../src');
const { Builder } = require('../../src/builder');

let qArr1 = [
  // #defineFunction
  { id: 'pow7', action: 'defineFunction', arguments: ['x'], math: 'pow(x, 7)' },
  { id: 'f3', action: 'defineFunction', arguments: ['x1', 'x2', 'x3'], math: 'sqrt(x1^2 + x2^2 + x3^2)' },
  { id: 'f4', action: 'defineFunction', arguments: [], math: '15*2' },
  { id: 'f5', action: 'defineFunction', arguments: ['x', 'y'], math: 'f4(x)^2' },
  // @Record
  { id: 'rec1', class: 'Record', assignments: {ode_: '1.1 * pow7(2) * 2.2'} },
  { id: 'rec2', class: 'Record', assignments: {ode_: '1.1 * sin(2) * 2.2'} }
];
let qArr2 = [
  { id: 'f7', action: 'defineFunction', arguments: ['x', 'y'], math: 'sss(x)^2' },
];
describe('Proper binding of functionDefinition', () => {
  it('rejects repeated argument names during a build without an audit', () => {
    const source = [
      {id: 'bad', action: 'defineFunction', arguments: ['x', 'x'], math: 'x'},
      {id: 'good', action: 'defineFunction', arguments: ['x', 'X'], math: 'x + X'}
    ];
    const builder = new Builder({importModule: {source: 'model.json', type: 'json'}},
      () => JSON.stringify(source)).run();

    const errors = builder.container.hetaErrors();
    expect(errors).to.have.lengthOf(1);
    expect(errors[0].opt).to.deep.equal({
      diagnosticCode: 'DUPLICATE_FUNCTION_ARGUMENT',
      id: 'bad',
      path: 'arguments',
      duplicateArguments: ['x']
    });
    expect(builder.container.functionDefStorage.has('bad')).to.equal(false);
    expect(builder.container.functionDefStorage.has('good')).to.equal(true);
  });

  var c1;
  it('Load proper elements', () => {
    c1 = new Container();
    c1.loadMany(qArr1);
    c1.knitMany();

    expect(c1.defaultLogs).lengthOf(0);
    c1.defaultLogs.length = 0;
  });
  
  it('ref to wrong function', () => {
    c1.load({
      id: 'f7', action: 'defineFunction', arguments: ['x', 'y'], math: 'sss(x)^2'
    });
    c1.knitMany();

    expect(c1.defaultLogs).lengthOf(1);
    c1.defaultLogs.length = 0;
  });

  it('lost argument inside math', () => {
    c1.load({
      id: 'f12', action: 'defineFunction', arguments: ['x', 'y'], math: 'f5()*pow(x,y)'
    });
    c1.knitMany();

    expect(c1.defaultLogs).lengthOf(2);
    c1.defaultLogs.length = 0;
  });

  it('allows variadic core functions inside a function definition', () => {
    const container = new Container();
    container.load({
      id: 'signLike', action: 'defineFunction', arguments: ['x'],
      math: 'piecewise(-1, x < 0, 1, x > 0, 0)'
    });

    expect(() => container.knitMany()).not.to.throw();
    expect(container.hetaErrors()).to.have.lengthOf(0);
  });

  it('lost argument inside ode_', () => {
    c1.load({
      id: 'rec3', class: 'Record', assignments: { ode_: 'f5()*pow(rec1, rec2)'}
    });
    c1.knitMany();

    expect(c1.defaultLogs).lengthOf(3);
    c1.defaultLogs.length = 0;
  });
  
  it('circular function', () => {
    c1.load({
      id: 'f6', action: 'defineFunction', arguments: ['x'], math: 'f6(x)^2'
    });
    c1.checkCircFunctionDef();
    
    expect(c1.defaultLogs).lengthOf(1);
    c1.defaultLogs.length = 0;
  });
  
  //it('Debugging', () => console.log(c1.hetaErrors()));
});

describe('Boolean function definitions', () => {
  it('allows a boolean function in a DSwitcher trigger', () => {
    const container = new Container();
    container.loadMany([
      { id: 'less', action: 'defineFunction', arguments: ['x', 'y'], math: 'x < y' },
      { id: 'isBelow', action: 'defineFunction', arguments: ['x', 'y'], math: 'less(x, y)' },
      { id: 'sw1', class: 'DSwitcher', trigger: 'isBelow(1, 2)' }
    ]);
    container.knitMany();

    expect(container.hetaErrors()).to.have.lengthOf(0);
    expect(container.namespaceStorage.get('nameless').get('sw1').trigger.toString())
      .to.equal('isBelow(1, 2)');
  });

  it('rejects a boolean function in numeric contexts', () => {
    const container = new Container();
    container.loadMany([
      { id: 'less', action: 'defineFunction', arguments: ['x', 'y'], math: 'x < y' },
      { id: 'cs1', class: 'CSwitcher', trigger: 'less(1, 2)' },
      { id: 'rec1', class: 'Record', assignments: { start_: 'less(1, 2)' } }
    ]);
    container.knitMany();

    let messages = container.hetaErrors().map((x) => x.msg);
    expect(messages).to.include('CSwitcher trigger "cs1" should be a numeric expression.');
    expect(messages).to.include('Record assignments "rec1" should be a numeric expression.');
  });
});
