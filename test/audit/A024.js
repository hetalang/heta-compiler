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
    automaticChecks: {A024: {description: 'No identifier conflicts across categories', severity: 'warn', options: {}}},
    manualChecks: {}
  }));
  return builder.container.defaultLogs.find(({opt}) => opt?.auditCode === 'A024');
}

function component(id, space) {
  return {id, space, class: 'Const', num: 1};
}

describe('A024 identifier conflicts across categories', () => {
  it('reports exact matches including built-in units and functions', () => {
    const event = audit([
      {action: 'setNS', space: 'other'},
      component('sin'), component('sin', 'other'), component('second'),
      {action: 'defineUnit', id: 'customId', units: 'second'},
      {action: 'defineFunction', id: 'customId', arguments: ['x'], math: 'x'}
    ]);
    expect(event.level).to.equal('warn');
    expect(event.opt.status).to.equal('fail');
    expect(event.opt.list).to.have.deep.members([
      {id: 'sin', kinds: ['component', 'function'], spaces: ['nameless', 'other']},
      {id: 'second', kinds: ['component', 'unit'], spaces: ['nameless']},
      {id: 'customId', kinds: ['unit', 'function'], spaces: []}
    ]);
  });

  it('allows different letter case and repeated component names across namespaces', () => {
    const event = audit([{action: 'setNS', space: 'other'}, component('Sin'), component('Sin', 'other')]);
    expect(event.level).to.equal('info');
    expect(event.opt.status).to.equal('pass');
  });
});
