/*
This module calculates units based on expressions
Records of the expressions must be bound before running the method
*/
const { Unit } = require('./unit');

/*
  _this : Node
  record : Record
*/
function _calcUnit(_this, record) {
  const logger = record.namespace.container.logger;
  let args = _this.args;

  if (_this.type === 'ParenthesisNode') {
    return _calcUnit(_this.content, record);
  } else if (_this.type === 'ConstantNode') {
    return new Unit(); // dimensionless
  } else if (_this.type === 'OperatorNode') {
    // calculate units of child nodes
    let argUnit = args.map((node) => _calcUnit(node, record));

    // check child nodes
    let isUndefined = argUnit
      .some((unit) => typeof unit === 'undefined');
    if (isUndefined) return undefined; // BRAKE

    // mark dimensionless children
    let argUnitDimensionless = argUnit
      .map((node) => node.equal(new Unit(), true));

    // return based on operators
    if (_this.fn === 'multiply') { // "*"
      return argUnit.slice(1).reduce(
        (accumulator, unit) => accumulator.multiply(unit),
        argUnit[0]
      );
    } else if (_this.fn === 'divide') { // "/"
      return argUnit.slice(1).reduce(
        (accumulator, unit) => accumulator.divide(unit),
        argUnit[0]
      );
    } else if (_this.fn === 'add' || _this.fn === 'subtract') { // "+" "-"
      let firstUnit = argUnit[0];
      argUnit.slice(1).forEach((unit) => {
        let isEqual = firstUnit.equal(unit, true);
        if (!isEqual) {
          let unitsExpr = argUnit.map((x) => x.toString()).join(' vs ');
          logger.warn(

            `Units inconsistency for "${record.index}" here "${_this.toString()}" : "${unitsExpr}"`,

            {diagnosticCode: 'UNIT_MISMATCH', space: record.space, id: record.id, expression: _this.toString(), unitExpression: unitsExpr}

          );
        }
      });
      return argUnit[0];
    } else if (_this.fn === 'larger' || _this.fn === 'smaller' || _this.fn === 'largerEq' || _this.fn === 'smallerEq' || _this.fn === 'unequal' || _this.fn === 'equal') { // ">" "<" ">=" "<=" "!="
      let isEqual = argUnit[0].equal(argUnit[1], true);
      if (!isEqual) {
        let unitsExpr = argUnit.map((x) => x.toString()).join(' vs ');
        logger.warn(

          `Units inconsistency for "${record.index}" for comparison here "${_this.toString()}" : "${unitsExpr}"`,

          {diagnosticCode: 'UNIT_MISMATCH', space: record.space, id: record.id, expression: _this.toString(), unitExpression: unitsExpr}

        );
      }
      return new Unit();
    } else if (_this.fn === 'and' || _this.fn === 'or' || _this.fn === 'xor' || _this.fn === 'not') {
      let someNotUL = argUnitDimensionless.some((x) => !x);
      if (someNotUL) {
        logger.warn(

          `Units inconsistency for "${record.index}" for logical operators here"${_this.toString()}", some of them is not dimensionless : "${argUnit}"`,

          {diagnosticCode: 'UNIT_DIMENSIONLESS_REQUIRED', space: record.space, id: record.id, expression: _this.toString(), argumentUnits: argUnit.map((unit) => unit.toString())}

        );
      }
      return new Unit();
    } else if (_this.fn === 'pow') { // ^
      let pArg = args[1];
      if (pArg.type === 'ConstantNode') { // x ^ 3
        return argUnit[0].power(pArg.value);
      } else if (pArg.type === 'ParenthesisNode' && pArg.content?.fn === 'divide' && pArg.content.args[0]?.type === 'ConstantNode' && pArg.content.args[1]?.type === 'ConstantNode') { // x ^ (1/2)
        let numerator = pArg.content.args[0].value;
        let denominator = pArg.content.args[1].value;
        return argUnit[0].power(numerator).root(denominator);
      } else { // x ^ y
        if (!argUnitDimensionless[0] || !argUnitDimensionless[1]) {
          let unitExpr = argUnit[0].toString() + '^' + argUnit[1].toString();
          logger.warn(

          `Units inconsistency for "${record.index}": the base and exponent must both be dimensionless unless the exponent is a number: "${_this.toString()}" : "${unitExpr}"`,

            {diagnosticCode: 'UNIT_EXPONENT_MISMATCH', space: record.space, id: record.id, expression: _this.toString(), unitExpression: unitExpr}

          );
        }

        return argUnit[0];
      }
    } else if (_this.fn === 'unaryPlus') {
      return argUnit[0];
    } else if (_this.fn === 'unaryMinus') {
      return argUnit[0];
    } else {
      throw new Error(`No method _calcUnit() for the operator : "${_this.fn}"`);
    }
  } else if (_this.type === 'FunctionNode') {
    // calculate units of child nodes
    let argUnit = args.map((node) => _calcUnit(node, record));

    // check child nodes
    let isUndefined = argUnit
      .some((unit) => typeof unit === 'undefined');
    if (isUndefined) return undefined; // BRAKE

    // mark dimensionless children
    let argUnitDimensionless = argUnit
      .map((node) => node.equal(new Unit(), true));

    // return units based on function names
    if (_this.fn.name === 'abs' || _this.fn.name === 'ceil' || _this.fn.name === 'floor') { // one argument, result units as in argument
      return argUnit[0];
    }
    if (_this.fn.name === 'add' || _this.fn.name === 'subtract' || _this.fn.name === 'max' || _this.fn.name === 'min') { // many arguments with equal units, result as first argument
      if (_this.fn.name === 'add' && argUnit.length === 0) {
        return new Unit();
      }
      let firstUnit = argUnit[0];
      argUnit.slice(1).forEach((unit) => {
        let isEqual = firstUnit.equal(unit, true);
        if (!isEqual) {
          let unitsExpr = argUnit.map((x) => x.toString()).join(' vs ');
          logger.warn(

            `Units inconsistency for "${record.index}" here "${_this.toString()}" : "${unitsExpr}"`,

            {diagnosticCode: 'UNIT_MISMATCH', space: record.space, id: record.id, expression: _this.toString(), unitExpression: unitsExpr}

          );
        }
      });
      return argUnit[0];
    }
    if (_this.fn.name === 'sign') { // sign()
      return new Unit();
    }
    if (_this.fn.name === 'multiply') { // multiply()
      if (argUnit.length === 0) {
        return new Unit();
      }
      return argUnit.slice(1).reduce(
        (accumulator, unit) => accumulator.multiply(unit),
        argUnit[0]
      );
    }
    if (_this.fn.name === 'divide') { // divide()
      return argUnit.slice(1).reduce(
        (accumulator, unit) => accumulator.divide(unit),
        argUnit[0]
      );
    }
    if (_this.fn.name === 'square') { // square()
      return argUnit[0].power(2);
    }
    if (_this.fn.name === 'cube') { // cube()
      return argUnit[0].power(3);
    }
    if (_this.fn.name === 'sqrt') { // sqrt()
      return argUnit[0].root(2);
    }
    if (_this.fn.name === 'pow') { // pow()
      let pArg = args[1];
      if (pArg.type === 'ConstantNode') { // pow(x, 2)
        return argUnit[0].power(pArg.value);
      } else if (pArg.fn === 'divide' && pArg.args[0]?.type === 'ConstantNode' && pArg.args[1]?.type === 'ConstantNode') { // pow(x, 1/2)
        let numerator = pArg.args[0].value;
        let denominator = pArg.args[1].value;
        return argUnit[0].power(numerator).root(denominator);
      } else { // pow(x, y)
        if (!argUnitDimensionless[0] || !argUnitDimensionless[1]) {
          let unitExpr = argUnit[0].toString() + '^' + argUnit[1].toString();
          logger.warn(

            `Units inconsistency for "${record.index}": pow() arguments must be dimensionless or second argument should be a number: "${_this.toString()}" : "${unitExpr}"`,

            {diagnosticCode: 'UNIT_EXPONENT_MISMATCH', space: record.space, id: record.id, expression: _this.toString(), unitExpression: unitExpr}

          );
        }

        return argUnit[0];
      }
    }
    if (_this.fn.name === 'nthRoot') {
      if (args[1].type === 'ConstantNode') { // nthRoot(x, 3)
        let n = args[1].value;
        return argUnit[0].root(n);
      } else { // nthRoot(x, y)
        if (!argUnitDimensionless[0] || !argUnitDimensionless[1]) {
          let unitExpr = argUnit[0].toString() + '^' + argUnit[1].toString();
          logger.warn(

            `Units inconsistency for "${record.index}": nthRoot() arguments must be dimensionless or second argument should be a number: "${_this.toString()}" : "${unitExpr}"`,

            {diagnosticCode: 'UNIT_EXPONENT_MISMATCH', space: record.space, id: record.id, expression: _this.toString(), unitExpression: unitExpr}

          );
        }

        return argUnit[0];
      }
    }
    if (_this.fn.name === 'log' || _this.fn.name === 'ln' || _this.fn.name === 'log10' || _this.fn.name === 'log2' ) {
      return new Unit();
    }
    if (_this.fn.name === 'logbase') {
      if (!argUnitDimensionless[1]) {
        let unitExpr = `logbase(${argUnit[0].toString()}, ${argUnit[1].toString()})`;
        logger.warn(

          `Units inconsistency for "${record.index}": second arguments of logbase() must be dimensionless "${_this.toString()}" => "${unitExpr}"`,

          {diagnosticCode: 'UNIT_DIMENSIONLESS_REQUIRED', space: record.space, id: record.id, expression: _this.toString(), argumentUnits: argUnit.map((unit) => unit.toString())}

        );
      }
      return new Unit();
    }
    if (_this.fn.name === 'ifgt' || _this.fn.name === 'ifge' || _this.fn.name === 'iflt' || _this.fn.name === 'ifle' || _this.fn.name === 'ifeq') {
      let isEqual0 = argUnit[0].equal(argUnit[1], true);
      if (!isEqual0) {
        let unitsExpr = `${argUnit[0].toString()} vs ${argUnit[1].toString()}`;
        logger.warn(

        `Units inconsistency in a conditional function for "${record.index}" here "${_this.toString()}" : "${unitsExpr}"`,

          {diagnosticCode: 'UNIT_MISMATCH', space: record.space, id: record.id, expression: _this.toString(), unitExpression: unitsExpr}

        );
      }
      let isEqual = argUnit[2].equal(argUnit[3], true);
      if (!isEqual) {
        let unitsExpr = `${argUnit[2].toString()} vs ${argUnit[3].toString()}`;
        logger.warn(

        `Units inconsistency in a conditional function for "${record.index}" here "${_this.toString()}" : "${unitsExpr}"`,

          {diagnosticCode: 'UNIT_MISMATCH', space: record.space, id: record.id, expression: _this.toString(), unitExpression: unitsExpr}

        );
      }
      return argUnit[2];
    }
    if (_this.fn.name === 'piecewise') {
      let firstUnit = argUnit[0];
      // check values
      let isCondition = true;
      for (let i = 1; i < argUnit.length; i++) {
        if (isCondition) {
          if (!argUnitDimensionless[i]) {
            logger.warn(

            `Units inconsistency for "${record.index}": boolean argument "${args[i]}" must be dimensionless in "${_this.toString()}", got "${argUnit[i]}"`,

              {diagnosticCode: 'UNIT_DIMENSIONLESS_REQUIRED', space: record.space, id: record.id, expression: _this.toString(), argumentUnits: argUnit.map((unit) => unit.toString())}

            );
          }
        } else {
          let isEqual = firstUnit.equal(argUnit[i], true);
          if (!isEqual) {
            let unitsExpr = `${firstUnit.toString()} vs ${argUnit[i]}`;
            logger.warn(

              `Units inconsistency for "${record.index}" here "${_this.toString()}" : "${unitsExpr}"`,

              {diagnosticCode: 'UNIT_MISMATCH', space: record.space, id: record.id, expression: _this.toString(), unitExpression: unitsExpr}

            );
          }
        }
        isCondition = !isCondition;
      }
      return firstUnit;
    }
    let simpleFunctions = [
      'exp', 'factorial',
      'acos', 'acot', 'acsc', 'asec', 'asin', 'atan', 'cos', 'cot', 'csc', 'sec', 'sin', 'tan',
      'acosh', 'acoth', 'acsch', 'asech', 'asinh', 'atanh', 'cosh', 'coth', 'csch', 'sech', 'sinh', 'tanh'
    ];
    if (simpleFunctions.indexOf(_this.fn.name) >=0 ) { // first argument must be dimensionless, result is dimensionless 
      if (!argUnitDimensionless[0]) {
        logger.warn(

          `Units inconsistency for "${record.index}": the argument must be dimensionless here "${_this.toString()}", got "${argUnit[0]}"`,

          {diagnosticCode: 'UNIT_DIMENSIONLESS_REQUIRED', space: record.space, id: record.id, expression: _this.toString(), argumentUnits: argUnit.map((unit) => unit.toString())}

        );
      }
      return new Unit();
    }
    if (_this.fnObj && _this.fnObj.math) { // user-defined functions
      // set units for internal FunctionDef arguments
      // TODO: need to rewrite with transform, because
      // traverse mutates Symbol nodes in FunctionDef but cloneDeep losts the nameObj, fnObj properties
      let newNode = _this.fnObj.math.exprParsed;
      newNode.traverse((node, path) => {
        if (node.isSymbolNode && path !== 'fn') {
          let ind = _this.fnObj.arguments.indexOf(node.name); // [x, y].indexOf(y)

          let u = argUnit[ind];
          node.nameObj = { unitsParsed: u };
        }
      });
      
      return _calcUnit(newNode, record);
    }
    // else
    return undefined; // cannot calculate
  } else if (_this.type === 'SymbolNode') {
    if (_this.name === 'exponentiale' || _this.name === 'pi')
      return new Unit(); // dimensionless
    if (!_this.nameObj) {
      logger.warn(
        `Cannot calculate units for "${record.index}" because reference "${_this.name}" is not bound.`,
        {diagnosticCode: 'UNIT_CALCULATION_FAILED', space: record.space, id: record.id, reference: _this.name}
      );
      return undefined;
    }
    if (typeof _this.nameObj.unitsParsed === 'undefined') {
      return undefined; // BRAKE
    } else {
      return _this.nameObj.unitsParsed;
    }
  } else if (_this.type === 'ConditionalNode') {
    // check units of condition
    _calcUnit(_this.condition, record); // expect to be dimensionless

    // check units of arguments
    let trueUnit = _calcUnit(_this.trueExpr, record);
    let falseUnit = _calcUnit(_this.falseExpr, record);
    if (typeof trueUnit === 'undefined' || typeof falseUnit === 'undefined')
      return undefined; // BRAKE
    
    let isEqual = trueUnit.equal(falseUnit, true);
    if (!isEqual) {
      let unitsExpr = `${trueUnit.toString()} vs ${falseUnit.toString()}`;
      logger.warn(

        `Units inconsistency in ternary operator for "${record.index}" here "${_this.toString()}" : "${unitsExpr}"`,

        {diagnosticCode: 'UNIT_MISMATCH', space: record.space, id: record.id, expression: _this.toString(), unitExpression: unitsExpr}

      );
    }
    return trueUnit;
  } else {
    throw new Error(`No method _calcUnit() for the node type : "${_this.type}"`);
  }
}

module.exports = _calcUnit;
