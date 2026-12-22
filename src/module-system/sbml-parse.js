const { _toMathExpr, _toNumericExpr } = require('./to-math-expr');
const { xml2js } = require('xml-js');
const { encodeXML } = require('entities');
const { Unit } = require('../core/unit');
const legalUnits = require('../legal-sbml-units');
const HetaLevelError = require('../heta-level-error');
const {
  buildGlobalIdResolver,
  buildLocalResolver,
  rewriteMathIdentifiers
} = require('./sbml-identifiers');

/**
 * Transforms text content of SBML file to Q-array.
 * 
 * @param {string} fileContent SBML file content.
 * @returns {array} Parsed content in Q-array format.
 */
function SBMLParse(fileText, options = {}) {
  return SBMLParseDetailed(fileText, options).qArr;
}

/**
 * Transforms SBML text into a Q-array and reports identifier changes made by
 * the importer.
 *
 * @param {string} fileText SBML document text.
 * @param {object} options SBML import options.
 *
 * @returns {{qArr: object[], renamed: object, created: string[]}} Parsed
 * content and identifier conversion report.
 */
function SBMLParseDetailed(fileText, options = {}) {
  let fileTextNoAnnotation = fileText.replace(/<annotation>([\s\S]*?)<\/annotation>/g, (match, p1) => {
    let res =  encodeXML(p1)
      .replace(/[\t\r\n]+/g, '');
    return `<annotation>${res}</annotation>`;
  });
  let JSBML;
  try {
    JSBML = xml2js(fileTextNoAnnotation, { compact: false });
  } catch (error) {
    // xml-js marks SAX syntax errors by setting `note` to the error itself.
    if (error.note === error) {
      throw new HetaLevelError(
        error.message,
        {diagnosticCode: 'MODULE_SYNTAX_ERROR'}
      );
    }
    throw error;
  }
  
 //let JSBML = xml2js(fileText, { compact: false });

  return jsbmlToQArr(JSBML, options);
}

/*
  Converst of JSON image of SBML to Heta array
*/
function jsbmlToQArr(JSBML, options = {}) {
  let qArr = [];
  let eventCounter = 1; // reset event counter
  let created = [];

  if (!JSBML.elements) {
    throw new HetaLevelError(
      'SBML document has no elements.',
      {diagnosticCode: 'INVALID_SBML_DOCUMENT', path: '/', reason: 'empty'}
    );
  }
  let sbml = JSBML.elements // <file>
    .find((x) => x.name === 'sbml'); // <sbml>
  if (!sbml) {
    throw new HetaLevelError(
      'SBML document does not contain an <sbml> element.',
      {diagnosticCode: 'INVALID_SBML_DOCUMENT', path: '/sbml', reason: 'missing'}
    );
  }
  if (!sbml.elements) {
    throw new HetaLevelError(
      'The <sbml> element has no child elements; a <model> element is required.',
      {diagnosticCode: 'INVALID_SBML_DOCUMENT', path: '/sbml', reason: 'empty'}
    );
  }
  rejectRequiredSBMLPackages(sbml);
  let model = sbml.elements
    .find((x) => x.name === 'model'); // <model>
  if (!model) {
    throw new HetaLevelError(
      'The <sbml> element does not contain a <model> element.',
      {diagnosticCode: 'INVALID_SBML_DOCUMENT', path: '/sbml/model', reason: 'missing'}
    );
  }
  if (!model.elements) {
    throw new HetaLevelError(
      'The <model> element has no child elements.',
      {diagnosticCode: 'INVALID_SBML_DOCUMENT', path: '/sbml/model', reason: 'empty'}
    );
  }
  rejectUnsupportedCoreMath(sbml);
  let sbmlLevel = Number.parseInt(sbml.attributes?.level);
  let { allocator, renamed, resolve } = buildGlobalIdResolver(model);

  // preliminary analyses listOfInitialAssignments to get variables to init in the beginning
  // it is applied for parameters which are @Records, not @Const
  let initialAssignmentsSymbols = model.elements
    .filter((x) => x.name === 'listOfInitialAssignments')
    .map((x) => x.elements)
    .flat(1)
    .filter((x) => x.name === 'initialAssignment')
    .map((x) => x.attributes?.symbol);

  // unit definition
  let unitDict = {};
  model.elements
    .filter((x) => x.name === 'listOfUnitDefinitions')
    .map((x) => x.elements)
    .flat(1)
    .filter((x) => x.name === 'unitDefinition')
    .forEach((x) => {
      unitDict[x.attributes.id] = unitDefinitionToUnits(x);
    });

  // get time units
  let timeUnits = model.attributes?.timeUnits;
  if (typeof timeUnits !== 'undefined') {
    let q = { action: 'update', id: 't' };
    let legalUnitIndex = legalUnits.indexOf(timeUnits);
    if (legalUnitIndex !== -1) { // if id in legal unit list
      q.units = Unit.fromQ([{ kind: timeUnits }]);
    } else if (unitDict[timeUnits] !== undefined) { // if id in unitDefinitions
      q.units = unitDict[timeUnits]; //.simplify(); 
    } else {
      q.units = Unit.fromQ([{ kind: timeUnits }]);
    }
    qArr.push(q); // add only if units presented
  }

  // function definitions
  model.elements
    .filter((x) => x.name === 'listOfFunctionDefinitions')
    .map((x) => x.elements)
    .flat(1)
    .filter((x) => x.name === 'functionDefinition')
    .forEach((x) => {
      let q = functionDefinitionToQ(x, resolve);
      qArr.push(q);
    });

  // species types, for IRT
  model.elements
    .filter((x) => x.name ==='listOfSpeciesTypes')
    .map((x) => x.elements)
    .flat(1)
    .filter((x) => x.name === 'speciesType')
    .forEach((x) => {
      let q = speciesTypeToQ(x, resolve);
      qArr.push(q);
    });

  // compartments
  let zeroSpatialDimensions = [];
  model.elements
    .filter((x) => x.name === 'listOfCompartments')
    .map((x) => x.elements)
    .flat(1)
    .filter((x) => x.name === 'compartment')
    .forEach((x) => {
      // collect compartments with zero dimention
      let isZero = x.attributes?.spatialDimensions === '0';
      if (isZero) {
        zeroSpatialDimensions.push(resolve(x.attributes?.id));
        // set zero initial size
        x.attributes = Object.assign({}, x.attributes, {size: '0'});
      }

      let q = compartmentToQ(x, unitDict, resolve);
      qArr.push(q);
    });

  // species
  model.elements
    .filter((x) => x.name === 'listOfSpecies')
    .map((x) => x.elements)
    .flat(1)
    .filter((x) => x.name === 'species')
    .forEach((x) => {
      let q = speciesToQ(x, zeroSpatialDimensions, qArr, unitDict, resolve);
      qArr.push(q);
    });

  // reactions
  model.elements
    .filter((x) => x.name === 'listOfReactions')
    .map((x) => x.elements)
    .flat(1)
    .filter((x) => x.name === 'reaction')
    .forEach((x) => {
      let qArr_add = reactionToQ(x, sbmlLevel, resolve, allocator, created);
      qArr = qArr.concat(qArr_add);
    });

  // parameters
  model.elements
    .filter((x) => x.name === 'listOfParameters')
    .map((x) => x.elements)
    .flat(1)
    .filter((x) => x.name === 'parameter')
    .forEach((x) => {
      let forceRecord = initialAssignmentsSymbols.indexOf(x.attributes?.id) >= 0;
      let q = parameterToQ(x, unitDict, forceRecord, sbmlLevel, resolve);
      qArr.push(q);
    });

  // initialAssignments
  model.elements
    .filter((x) => x.name === 'listOfInitialAssignments')
    .map((x) => x.elements)
    .flat(1)
    .filter((x) => x.name === 'initialAssignment')
    .forEach((x) => {
      let q = initialAssignmentToQ(x, resolve);
      qArr.push(q);
    });

  // assignmentRules
  model.elements
    .filter((x) => x.name === 'listOfRules')
    .map((x) => x.elements)
    .flat(1)
    .filter((x) => x.name === 'assignmentRule')
    .forEach((x) => {
      let q = assignmentRuleToQ(x, resolve);
      qArr.push(q);
    });

  // algebraicRules
  let algebraicRules = model.elements
    .filter((x) => x.name === 'listOfRules')
    .map((x) => x.elements)
    .flat(1)
    .filter((x) => x.name === 'algebraicRule');
  if (algebraicRules.length !== 0) {
    throw new HetaLevelError(
      'SBML algebraic rules are not supported.',
      {diagnosticCode: 'UNSUPPORTED_SBML_ALGEBRAIC_RULE', element: 'algebraicRule', count: algebraicRules.length}
    );
  }

  // rateRules
  model.elements
    .filter((x) => x.name === 'listOfRules')
    .map((x) => x.elements)
    .flat(1)
    .filter((x) => x.name === 'rateRule')
    .forEach((x) => {
      let target = resolve(x.attributes?.variable);
      let species = qArr.find((q) => q.id === target && q.class === 'Species');
      let qArr_add = rateRuleToQ(x, resolve, allocator, created);
      if (species && !species.isAmount) {
        options.logger?.warn(
          `SBML <rateRule variable="${x.attributes?.variable}"> targets concentration species "${x.attributes?.variable}" in compartment "${species.compartment}". `
          + `It is imported as Process "${qArr_add[0].id}"; exported simulations may differ from SBML semantics, especially when the compartment changes.`,
          { type: 'SBMLImportWarning', diagnosticCode: 'SBML_RATE_RULE_CONCENTRATION_SEMANTICS', target: x.attributes?.variable, compartment: species.compartment }
        );
      }
      qArr = qArr.concat(qArr_add);
    });

  // events
  model.elements
    .filter((x) => x.name === 'listOfEvents')
    .map((x) => x.elements)
    .flat(1)
    .filter((x) => x.name === 'event')
    .forEach((x) => {
      let qs = eventToQ(x, eventCounter++, options, resolve, allocator, created);
      qArr = qArr.concat(qs);
    });

  return {
    qArr,
    renamed: Object.fromEntries(renamed),
    created
  };
}

/*
  transform SBML-like unit definition to Heta-like unit array
*/
function unitDefinitionToUnits(x){
  let units = x.elements
    .filter((x) => x.name === 'listOfUnits')[0]
    .elements
    .map((element) => {
      let { kind, multiplier, scale, exponent } = element.attributes;
      return {
        kind: kind,
        multiplier: (multiplier || 1) * 10**(scale || 0),
        exponent: parseInt(exponent) || 1
      };
    });

  return Unit.fromQ(units);
}


/*
  transform SBML-like function definition to Heta-like unit array
*/
function functionDefinitionToQ(x, resolve) {

  let q = {
    action: 'defineFunction',
    id: resolve(x.attributes.id)
  };

  let mathElement = x.elements?.find((y) => y.name === 'math');
  let lambdaElement = mathElement?.elements?.find((y) => y.name === 'lambda');

  if (!mathElement || !lambdaElement ) {
    const element = mathElement ? 'lambda' : 'math';
    throw new HetaLevelError(
      `SBML function definition "${q.id}" is missing a <${element}> element.`,
      {diagnosticCode: 'INVALID_SBML_FUNCTION_DEFINITION', id: q.id, element, reason: 'missing'}
    );
  }

  // get argument ids
  let sourceArguments = lambdaElement.elements
    ?.filter((y) => y.name === 'bvar')
    .map((y) => y.elements && y.elements.find((z) => z.name === 'ci'))
    .map((y) => y.elements && y.elements.find((z) => z.type === 'text'))
    .map((y) => y.text.trim());
  let localResolve = buildLocalResolver(sourceArguments, resolve);
  q.arguments = sourceArguments.map((id) => localResolve(id));

  // get expression
  let notBvarElement = lambdaElement.elements
    ?.find((y) => y.name !== 'bvar');
  if (!notBvarElement) {
    throw new HetaLevelError(
      `MathML <lambda> for function "${q.id}" has no function body.`,
      {diagnosticCode: 'INVALID_SBML_EXPRESSION', id: q.id, element: 'lambda', reason: 'missing_body'}
    );
  }
  rewriteMathIdentifiers(notBvarElement, localResolve);
  q.math = _toMathExpr(notBvarElement);


  return q;
}

/*
  Converts common properties to Heta Object
*/
function baseToQ(x, resolve = (id) => id){
  let q = {
    id: x.attributes?.id === undefined ? undefined : resolve(x.attributes.id),
    title: x.attributes?.name,
    aux: {}
  };
  // set metaid
  let metaid = x.attributes?.metaid;
  if (metaid !== undefined) q.aux.metaid = metaid;
  // set sboTerm
  let sboTerm = x.attributes?.sboTerm;
  if (sboTerm !== undefined) q.aux.sboTerm = sboTerm;
  // take only first notes
  let notes = x.elements?.find((y) => y.name === 'notes');
  if (notes) q.notes = _toMarkdown(notes.elements);
  // annotation
  //annotation && (q.aux.annotation = _toAux(annotation.elements));
  let annotation = x.elements?.find((y) => y.name === 'annotation');
  let annotationContent = annotation?.elements?.map((x) => x.text).join('');
  !!annotationContent && (q.xmlAnnotation = annotationContent);

  return q;
}

function _toMarkdown(elements = []){
  let text = elements.map((x) => {
    if (x.type === 'text') {
      return x.text.replace(/\r*\n/g, '');
    } else {
      switch (x.name) {
      case 'body':
      case 'div':
      case 'p':
        return _toMarkdown(x.elements) + '\n\n';
        //break;
      case 'b':
      case 'strong':
        return '**' + _toMarkdown(x.elements) + '**';
        //break;
      case 'i':
        return '_' +_toMarkdown(x.elements) + '_';
        //break;
      case 'ul': {
        let list = x.elements.map((y) => '  * ' +_toMarkdown(y.elements))
          .join('\n');
        return list;
        //break;
      }
      case 'ol': {
        let list = x.elements.map((y) => '  1. ' +_toMarkdown(y.elements))
          .join('\n');
        return list;
        //break;
      }
      case 'a': {
        let href = x.attributes?.href;
        //let title = x.attributes?.title;
        return '[' + _toMarkdown(x.elements) + '](' + href + ')';
        //break;
      }
      case 'h1':
        return '# ' + _toMarkdown(x.elements) + '\n\n';
        //break;
      case 'h2':
        return '## ' + _toMarkdown(x.elements) + '\n\n';
        //break;
      case 'h3':
        return '### ' + _toMarkdown(x.elements) + '\n\n';
        //break;
      case 'h4':
        return '#### ' + _toMarkdown(x.elements) + '\n\n';
        //break;
      case 'h5':
        return '##### ' + _toMarkdown(x.elements) + '\n\n';
        //break;
      case 'h6':
        return '###### ' + _toMarkdown(x.elements) + '\n\n';
        //break;
      default:
        return _toMarkdown(x.elements);
      }
    }
  }).join('');

  return text;
}

// TODO: use the same result as in SBMLViewer
function _toAux(elements){
  return elements;
}

function speciesTypeToQ(x, resolve){
  let q = baseToQ(x, resolve);
  q.class = 'Component';
  
  return q;
}

function compartmentToQ(x, unitDict = {}, resolve = (id) => id){
  let q = baseToQ(x, resolve);

  q.class = 'Compartment';
  q.boundary = x.attributes?.constant !== 'false';
  let num = x.attributes?.size;
  
  if (num !== undefined) {
    q.assignments = { start_: SBMLValueToNumber(num) };
  }
  // units
  let unitId = x.attributes?.units;
  if (typeof unitId !== 'undefined') {
    let legalUnitIndex = legalUnits.indexOf(unitId); //
    if (legalUnitIndex !== -1) { // if id in legal unit list
      q.units = Unit.fromQ([{ kind: unitId }]);
    } else if (unitDict[unitId] !== undefined){
      q.units = unitDict[unitId].simplify('dimensionless');
    } else {
      q.units = Unit.fromQ([{ kind: unitId }]);
      // the alternative solution is to throw undeclared units
      //throw new HetaLevelError(`No unitDeclaration "${unitId}" used for compartment "${q.id}"`);
    }
  }

  // compartmentType
  let compartmentType = x.attributes?.compartmentType;
  if (compartmentType !== undefined) {
    q.tags = [resolve(compartmentType)];
  }

  return q;
}

function speciesToQ(x, zeroSpatialDimensions = [], qArr = [], unitDict = {}, resolve = (id) => id){
  let q = baseToQ(x, resolve);

  q.class = 'Species';
  q.boundary = x.attributes?.constant === 'true' 
    || x.attributes?.boundaryCondition === 'true';
  q.compartment = x.attributes?.compartment === undefined ? undefined : resolve(x.attributes.compartment);
  q.isAmount = x.attributes?.hasOnlySubstanceUnits === 'true'
    || zeroSpatialDimensions.indexOf(q.compartment) >= 0;
  let concentration = x.attributes?.initialConcentration;
  let amount = x.attributes?.initialAmount;
  if (concentration !== undefined && !q.isAmount) {
    q.assignments = { start_: SBMLValueToNumber(concentration) };
  } else if (concentration !== undefined && q.isAmount) {
    q.assignments = { start_: SBMLValueToNumber(concentration) + '*' + q.compartment };
  } else if (amount !== undefined && !q.isAmount) {
    q.assignments = { start_: SBMLValueToNumber(amount) + '/' + q.compartment };
  } else if (amount !== undefined && q.isAmount) {
    q.assignments = { start_: SBMLValueToNumber(amount) };
  }
  // speciesType
  let speciesType = x.attributes?.speciesType;
  if (speciesType !== undefined) q.tags = [resolve(speciesType)];

  // units
  let substanceUnitId = x.attributes?.substanceUnits;
  if (typeof substanceUnitId !== 'undefined') {
    // find compartment units
    let compartmentComponent = qArr.find((component) => component.id === q.compartment);
    if (!compartmentComponent)
      throw new HetaLevelError(
        `Compartment "${q.compartment}" for "${q.id}" is not found in SBML`,
        {diagnosticCode: 'INVALID_SBML_REFERENCE', id: q.id, reference: q.compartment, path: 'compartment'}
      );
    let compartmentUnits = compartmentComponent.units;

    // set species units
    let legalUnitIndex = legalUnits.indexOf(substanceUnitId);
    if (legalUnitIndex !== -1) { // if id in legal unit list
      let amountUnits = Unit.fromQ([{ kind: substanceUnitId }]);
      if (q.isAmount) {
        q.units = amountUnits;
      } else if (compartmentUnits !== undefined) {
        q.units = amountUnits
          .divide(compartmentUnits)
          .simplify();
      }
    } else if (unitDict[substanceUnitId] !== undefined) {
      let amountUnits = unitDict[substanceUnitId];
      // set amount or concentration units
      if (q.isAmount) {
        q.units = amountUnits
          .simplify();
      } else if (compartmentUnits !== undefined) {
        q.units = amountUnits
          .divide(compartmentUnits)
          .simplify();
      }
    } else {
      let amountUnits = Unit.fromQ([{ kind: substanceUnitId }]);
      if (q.isAmount) {
        q.units = amountUnits;
      } else if (compartmentUnits !== undefined) {
        q.units = amountUnits
          .divide(compartmentUnits)
          .simplify();
      }
      // alternative solution is to throw error for undeclared "substance"
      // throw new HetaLevelError(`No unitDeclaration "${substanceUnitId}" used for species "${q.id}"`);
    }
  }

  return q;
}

function reactionToQ(x, sbmlLevel, resolve = (id) => id, allocator, created){
  let qArr = [];
  let localConstTranslate = [];
  let q = baseToQ(x, resolve);

  q.class = 'Reaction';

  let kineticLaw = x.elements?.find((y) => y.name === 'kineticLaw');
  
  // local parameters
  let listOfParameters = kineticLaw?.elements?.find((y) => y.name === 'listOfParameters' || y.name === 'listOfLocalParameters');
  if (listOfParameters) {
    let parameters = listOfParameters.elements
      .filter((y) => y.name === 'parameter' || y.name === 'localParameter');
    parameters.forEach((y) => {
      let id = y.attributes?.id;
      let newId = allocator.generatedName('local_' + q.id + '_' + id);
      created.push(newId);
      // set translator
      localConstTranslate.push({id, newId});
      // add component
      qArr.push({
        class: 'Const',
        id: newId,
        num: SBMLValueToNumber(y.attributes?.value)
      });
    });
  }
  // math
  let math = kineticLaw?.elements?.find((y) => y.name === 'math');
  if (math) {
    let localIds = new Map(localConstTranslate.map((item) => [item.id, item.newId]));
    rewriteMathIdentifiers(math, (id) => localIds.get(id) || resolve(id));
    let expr = _toMathExpr(math);
    q.assignments = { ode_: expr };
  }

  // In SBML Level 2, reversible is optional with a default of true. In
  // Level 3 it is required and has no default, so preserve an omission.
  if (x.attributes?.reversible !== undefined) {
    q.reversible = x.attributes.reversible !== 'false';
  } else if (sbmlLevel === 2) {
    q.reversible = true;
  }
  
  // check if fast
  let fast = x.attributes?.fast === 'true' ;
  // q.aux.fast = fast;
  if (fast) {
    throw new HetaLevelError(
      `SBML fast reaction "${q.id}" is not supported.`,
      {diagnosticCode: 'UNSUPPORTED_SBML_FAST_REACTION', id: q.id, path: 'fast'}
    );
  }

  // products
  let products = x.elements?.find((y) => y.name === 'listOfProducts');
  if (products?.elements) {
    var actors0 = products.elements
      .filter((y) => y.name === 'speciesReference')
      .map((y) => {
        // check stoichiometry as an expression
        let stoichiometryExpr = (y.elements || [])
          .filter((z) => z.name === 'stoichiometryMath');
        if (stoichiometryExpr.length > 0)
          throw new HetaLevelError(
            `SBML stoichiometryMath is not supported for product "${y.attributes?.species}" in reaction "${q.id}".`,
            {diagnosticCode: 'UNSUPPORTED_SBML_STOICHIOMETRY_MATH', id: q.id, species: y.attributes?.species, path: 'listOfProducts'}
          );

        // get constant stoichiometry
        let stoichiometry = y.attributes?.stoichiometry || '1';
        return {
          target: resolve(y.attributes?.species),
          stoichiometry: Number.parseFloat(stoichiometry)
        };
      });
  } else {
    actors0 = [];
  }

  // reactants
  let reactants = x.elements?.find((y) => y.name === 'listOfReactants');
  if (reactants?.elements) {
    var actors1 = reactants.elements
      .filter((y) => y.name === 'speciesReference')
      .map((y) => {
        // check stoichiometry as an expression
        let stoichiometryExpr = (y.elements || [])
          .filter((z) => z.name === 'stoichiometryMath');
        if (stoichiometryExpr.length > 0)
          throw new HetaLevelError(
            `SBML stoichiometryMath is not supported for reactant "${y.attributes?.species}" in reaction "${q.id}".`,
            {diagnosticCode: 'UNSUPPORTED_SBML_STOICHIOMETRY_MATH', id: q.id, species: y.attributes?.species, path: 'listOfReactants'}
          );

        // get constant stoichiometry
        let stoichiometry = y.attributes?.stoichiometry || '1';
        return {
          target: resolve(y.attributes?.species),
          stoichiometry: (-1) * Number.parseFloat(stoichiometry)
        };
      });
  } else {
    actors1 = [];
  }

  q.actors = actors0.concat(actors1);
  const listOfModifiers = x.elements?.find((y) => y.name === 'listOfModifiers');
  // An absent list lets the builder infer modifiers from the kinetic law.
  if (listOfModifiers) {
    q.modifiers = (listOfModifiers.elements ?? [])
      .filter((y) => y.name === 'modifierSpeciesReference')
      .map((y) => ({target: resolve(y.attributes?.species)}));
  }

  // add reaction q
  qArr.push(q);
  return qArr;
}

function parameterToQ(x, unitDict = {}, forceRecord = false, sbmlLevel, resolve = (id) => id){
  let q = baseToQ(x, resolve);

  // SBML Level 2 defaults an omitted constant attribute to true.
  let isConstant = x.attributes?.constant === 'true'
    || (sbmlLevel === 2 && x.attributes?.constant === undefined);
  let num = x.attributes?.value;
  if (isConstant && !forceRecord) {
    q.class = 'Const';
    if (num !== undefined) {
      q.num = SBMLValueToNumber(num);
    }
  } else if (isConstant) {
    q.class = 'Record';
    if (num !== undefined) {
      q.assignments = { start_: SBMLValueToNumber(num) };
    }
    q.boundary = true;
  } else {
    q.class = 'Record';
    if (num !== undefined) {
      q.assignments = { start_: SBMLValueToNumber(num) };
    }
  }

  // units
  let unitId = x.attributes?.units;
  if (typeof unitId !== 'undefined') {
    let legalUnitIndex = legalUnits.indexOf(unitId); //
    if (legalUnitIndex !== -1) { // if id in legal unit list
      q.units = Unit.fromQ([{ kind: unitId }]);
    } else if (unitDict[unitId] !== undefined) { // if id in unitDefinitions
      // I removed simplify here to support pretty units in IRT
      q.units = unitDict[unitId]; //.simplify(); 
    } else {
      q.units = Unit.fromQ([{ kind: unitId }]);
      // alternative solution is to throw undeclared "unit"
      //throw new HetaLevelError(`No unitDeclaration "${unitId}" as required for parameter "${q.id}"`);
    }
  }

  return q;
}

function initialAssignmentToQ(x, resolve = (id) => id){
  let q = {
    id: resolve(x.attributes?.symbol),
  };

  let math = x.elements?.find((y) => y.name === 'math');
  if (math !== undefined) {
    rewriteMathIdentifiers(math, resolve);
    q.assignments = {start_: _toMathExpr(math)};
  }

  return q;
}

function assignmentRuleToQ(x, resolve = (id) => id){
  let q = {
    id: resolve(x.attributes?.variable)
  };

  let math = x.elements?.find((y) => y.name === 'math');
  if (math !== undefined) {
    rewriteMathIdentifiers(math, resolve);
    q.assignments = { ode_: _toMathExpr(math) };
  }

  return q;
}

function rateRuleToQ(x, resolve = (id) => id, allocator, created){
  let q0 = baseToQ(x, resolve);

  let target = resolve(x.attributes?.variable);
  q0.id = allocator.generatedName('rate_' + target);
  created.push(q0.id);
  q0.class = 'Process';
  q0.actors = [{
    stoichiometry: 1,
    target: target
  }];

  let math = x.elements?.find((y) => y.name === 'math');
  if (math !== undefined) {
    rewriteMathIdentifiers(math, resolve);
    q0.assignments = { ode_: _toMathExpr(math) };
  }

  // remove boundary for Species, because Heta does not change boundary species, but SBML does.
  let q1 = { id: target, boundary: false };

  return [q0, q1];
}

function eventToQ(x, eventCounter, options = {}, resolve = (id) => id, allocator, created){
  let qArr = [];

  let switcher = baseToQ(x, resolve);
  // convert to `CSwitcher`
  switcher.class = options.useCSwitcher ? 'CSwitcher' : 'DSwitcher';
  if (switcher.id === undefined) {
    switcher.id = allocator.generatedName('event_' + eventCounter);
    created.push(switcher.id);
  }

  // useValuesFromTriggerTime
  //let useValuesFromTriggerTime = x.attributes?.useValuesFromTriggerTime !== 'false';

  // trigger
  let trigger = x.elements?.find((y) => y.name === 'trigger');
  if (trigger?.attributes?.initialValue === 'false') switcher.atStart = true;
  let triggerMath = trigger?.elements?.find((y) => y.name === 'math');
  if (triggerMath) {
    rewriteMathIdentifiers(triggerMath, resolve);
    let trigger = options.useCSwitcher
      ? _toNumericExpr(triggerMath)
      : _toMathExpr(triggerMath);
    switcher.trigger = trigger;
    qArr.push(switcher);
  }

  let delay = x.elements?.find((y) => y.name === 'delay');
  if (delay !== undefined) {
    throw new HetaLevelError(
      `SBML event delay is not supported on import for event "${switcher.id}". Heta Compiler cannot preserve delayed event execution.`,
      {diagnosticCode: 'UNSUPPORTED_SBML_EVENT_DELAY', id: switcher.id, path: 'delay'}
    );
  }
  let priority = x.elements?.find((y) => y.name === 'priority');
  let priorityMath = priority?.elements?.find((y) => y.name === 'math');
  if (priorityMath !== undefined) {
    rewriteMathIdentifiers(priorityMath, resolve);
    switcher.priority = _toMathExpr(priorityMath);
  }
  // assignments
  let assignments = x.elements?.find((y) => y.name === 'listOfEventAssignments');
  if (assignments?.elements !== undefined) {
    assignments.elements
      .filter((y) => y.name === 'eventAssignment')
      .forEach((y) => {
        let assign = {
          id: resolve(y.attributes?.variable),
          assignments: {}
        };

        let math = y.elements?.find((z) => z.name === 'math');
        if (math !== undefined) {
          rewriteMathIdentifiers(math, resolve);
          assign.assignments[switcher.id] = _toMathExpr(math);
        }
        qArr.push(assign);
      });
  }

  return qArr;
}

/**
 * Rejects SBML Level 3 packages that declare themselves required.
 * Their semantics can change the Core model and are not implemented by this importer.
 *
 * @param {object} sbml Root SBML XML element.
 */
function rejectRequiredSBMLPackages(sbml) {
  let attributes = sbml.attributes || {};
  let packages = Object.entries(attributes)
    .filter(([name, value]) => name.endsWith(':required') && String(value).toLowerCase() === 'true')
    .map(([name]) => {
      let prefix = name.slice(0, -':required'.length);
      let uri = attributes[`xmlns:${prefix}`];
      let match = uri?.match(/^https?:\/\/www\.sbml\.org\/sbml\/level3\/version\d+\/([^/]+)\/version\d+\/?$/);
      return match ? { name: match[1], uri } : undefined;
    })
    .filter((pkg) => pkg !== undefined && pkg.name !== 'core');

  if (packages.length > 0) {
    let details = packages.map(({ name, uri }) => `"${name}" (${uri})`).join(', ');
    throw new HetaLevelError(`SBML Level 3 package with required="true" is not supported: ${details}.`, {diagnosticCode: "INVALID_SBML_DOCUMENT", path: '/sbml', packages});
  }
}

/**
 * Rejects unsupported SBML Core MathML constructs before selectively imported
 * elements, such as event priorities, can discard them silently.
 *
 * @param {object} sbml Root SBML XML element.
 */
function rejectUnsupportedCoreMath(sbml) {
  let speciesReferenceIds = new Set();
  walkElements(sbml, (element) => {
    if (element.name === 'speciesReference' && element.attributes?.id !== undefined) {
      speciesReferenceIds.add(element.attributes.id);
    }
  });

  let visit = (element, localIds = new Set()) => {
    let childLocalIds = new Set(localIds);
    if (element.name === 'kineticLaw') {
      findLocalParameterIds(element).forEach((id) => childLocalIds.add(id));
    } else if (element.name === 'lambda') {
      element.elements
        ?.filter((child) => child.name === 'bvar')
        .map((bvar) => bvar.elements?.find((child) => child.name === 'ci')?.elements?.[0]?.text?.trim())
        .filter((id) => id !== undefined)
        .forEach((id) => childLocalIds.add(id));
    }

    if (element.name === 'csymbol'
      && element.attributes?.definitionURL === 'http://www.sbml.org/sbml/symbols/delay') {
      throw new HetaLevelError('SBML MathML CSymbolDelay is not supported.',
        {diagnosticCode: 'UNSUPPORTED_SBML_DELAY_SYMBOL', element: 'csymbol'});
    }

    if (element.name === 'ci') {
      let id = element.elements?.[0]?.text?.trim();
      if (speciesReferenceIds.has(id) && !childLocalIds.has(id)) {
        throw new HetaLevelError(`SBML MathML SpeciesReferenceInMath is not supported: "${id}".`, {diagnosticCode: "INVALID_SBML_EXPRESSION", element: 'ci', id});
      }
    }

    element.elements?.forEach((child) => visit(child, childLocalIds));
  };

  visit(sbml);
}

function findLocalParameterIds(kineticLaw) {
  return kineticLaw.elements
    ?.filter((element) => element.name === 'listOfParameters' || element.name === 'listOfLocalParameters')
    .flatMap((list) => list.elements || [])
    .filter((element) => element.name === 'parameter' || element.name === 'localParameter')
    .map((parameter) => parameter.attributes?.id)
    .filter((id) => id !== undefined) || [];
}

function walkElements(element, callback) {
  callback(element);
  element.elements?.forEach((child) => walkElements(child, callback));
}

function SBMLValueToNumber(value) {
  if (value.replace(/ /g, '') === 'INF') {
    return Infinity;
  } else if (value.replace(/ /g, '') === '-INF') {
    return -Infinity;
  } else if (value.replace(/ /g, '') === 'NaN') {
    return NaN;
  } else {
    return Number.parseFloat(value);
  }
}

module.exports = { SBMLParse, SBMLParseDetailed };
