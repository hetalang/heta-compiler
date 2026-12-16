const { Process, _Effector, Actor } = require('./process');
const { UnitTerm } = require('./unit-term');
const { ajv } = require('../ajv');

const schema = {
  type: 'object',
  properties: {
    reversible: {oneOf: [
      { enum: [true, false, 1, 0], default: true },
      { type: 'null' }
    ]},
    modifiers: {oneOf: [
      {
        type: 'array',
        items: {
          oneOf: [
            { '$ref': '#/definitions/Effector' },
            { '$ref': '#/definitions/ID' }
          ]
        }
      },
      { type: 'null' }
    ]}
  },
  errorMessage: {
    properties: {
      modifiers:  'is not an array of ids or modifiers.'
    }
  },
  definitions: {
    Effector: {
      description: 'Abstract class for modifiers and actors',
      type: 'object',
      required: ['target'],
      properties: {
        target: { '$ref': '#/definitions/ID' }
      }
    },
    Actor: {
      allOf: [
        { '$ref': '#/definitions/Effector' },
        {
          type: 'object',
          properties: {
            stoichiometry: { type: 'number' }
          }
        }
      ],
      example: { target: 'x1', stoichiometry: -1 }
    },
    ID: {
      description: 'First character is letter, others are letter, digit or lodash.',
      type: 'string',
      minLength: 1,
      pattern: '^[_a-zA-Z][_a-zA-Z0-9]*$',
      example: 'x_12_'
    }
  }
};

/*
  Reaction class

  reaction1 @Reaction {
    modifiers: [M!, M2]
  };
  reaction2 @Reaction {
    modifiers: [{target: M1}, {target: M2}]
  };
*/
class Reaction extends Process {
  constructor(isCore = false){
    super(isCore);
    this.modifiers = [];
    this._hasExplicitModifiers = false;
  }
  merge(q = {}){
    super.merge(q);
    let logger = this._container?.logger;
    let valid = Reaction.isValid(q, logger);

    if (valid) {
      if (q.modifiers !== undefined) {
        this._hasExplicitModifiers = q.modifiers !== null;
        this.modifiers = (q.modifiers ?? []).map((mod) => {
          if (typeof mod==='string') {
            return new Modifier({target: mod});
          } else {
            return new Modifier(mod);
          }
        });
      }
      
      if (q.compartment === null) {
        delete this.compartment;
      } else if (q.compartment !== undefined) {
        this.compartment = q.compartment;
      }
    }
    
    return this;
  }
  get className() {
    return 'Reaction';
  }
  clone(){
    let clonedComponent = super.clone();

    // Namespace imports bind and infer modifiers again after renaming references.
    if (this._hasExplicitModifiers) {
      clonedComponent._hasExplicitModifiers = true;
      clonedComponent.modifiers = this.modifiers.map((modifier) => modifier.clone());
    }

    return clonedComponent;
  }
  inferModifiers(){
    if (!this.hasExplicitModifiers) this.modifiers = this.calculateModifiers();
  }
  get hasExplicitModifiers(){
    return this._hasExplicitModifiers;
  }
  calculateModifiers(){

    const actors = new Set(this.actors.map(({target}) => target));
    const visited = new Set([this]);
    const pending = [this];
    const modifiers = [];
    while (pending.length > 0) {
      const record = pending.pop();
      for (const {nameObj: target} of record.assignments.ode_?.dependOnNodes() ?? []) {
        if (!target || visited.has(target)) continue;
        visited.add(target);
        // A species is a dependency itself. Its initial value is outside the rate expression.
        if (target.instanceOf('Species')) {
          if (!actors.has(target.id)) {
            const modifier = new Modifier({target: target.id});
            modifier.targetObj = target;
            modifiers.push(modifier);
          }
        } else if (target.instanceOf('Record') && target.assignments.ode_) {
          pending.push(target);
        }
      }
    }
    return modifiers;
  }
  toQ(options = {}){
    let res = super.toQ(options);
    if (this._hasExplicitModifiers) {
      res.modifiers = options.simplifyModifiers
        ? this.modifiers.map((modifier) => modifier.target )
        : this.modifiers.map((modifier) => { return { target: modifier.target }; });
    }

    if (this.compartment !== undefined) res.compartment = this.compartment;

    return res;
  }
  toFlat(options = {}){
    const res = super.toFlat(options);
    // CSV readers drop empty cells, so use a literal marker for an explicit empty list.
    if (res['modifiers[]'] === '') res['modifiers[]'] = '[]';
    return res;
  }
  get legalTerms(){
    return [
      new UnitTerm([{kind: 'amount'}, {kind: 'time', exponent: -1}]),
      new UnitTerm([{kind: 'mass'}, {kind: 'time', exponent: -1}])
    ];
  }
  static get validate() {
    return ajv.compile(schema);
  }
}

Reaction._requirements = {
  actors: { 
    required: false, 
    isArray: true, path: 'target', 
    isReference: true, targetClass: 'Species', setTarget: true 
  },
  modifiers: {
    required: false, 
    isArray: true, path: 'target', 
    isReference: true, targetClass: 'Species', setTarget: true 
  },
  compartment: {
    required: false,
    isArray: false,
    isReference: true, targetClass: 'Compartment', setTarget: true 
  }
};

class Modifier extends _Effector {
}

class Reactant extends Actor {
}

module.exports = {
  Reaction,
  Modifier,
  Reactant
};
