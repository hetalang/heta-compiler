const { Namespace } = require('../namespace');
const { Expression, math } = require('../core/expression');
const TopoSort = require('@insysbio/topo-sort');
const HetaLevelError = require('../heta-level-error');
const { toMathJSONNumber } = require('./special-numbers');

// XXX: Still not sure if Expression clone() is required here
// Currently I do not use clone().

/*
    Function converting concrete Namespace to DynMS format.
    Chosen solution:
    - initial values for `dynamic` and `static` can be either numbers or expressions depending on constants only.
    - when converting init expressions for states we substitute:
        - other states by init expressions
        - rules by their expressions
        - constants stay as they are
    - we create a new state with _amt_ suffix for concentrations
    - we do not create new constants
*/
Namespace.prototype.makeDynMSModel = function({
    renderExpression = (expr) => expr instanceof Expression ? expr.toMathJSON() : expr,
    renderODEExpression = renderExpression,
    renderNumber = toMathJSONNumber
} = {}) {
    //let { logger } = this.container;

    // generate constants list
    let constants = this.selectByClassName('Const')
        .map((x) => {
            let value = renderNumber(x.num);
            return { id: x.id, value, title: x.title };
        });

    // generate states list: not only dynamic, but also static
    let statesInfo = this.selectByInstanceOf('Record')
        .filter((x) => !x.isRule)
        .map((x) => {
            let isConcentration = x.instanceOf('Species') && !x.isAmount;
            let initialAssignment = x.assignments['start_'];
            let num = initialAssignment.num; // use getter from Expression
            let title = x.title;

            if (isConcentration) {
                var stateId = x.id + '_amt_';
                var expr = initialAssignment.multiply(x.compartment);
            } else {
                stateId = x.id;
                expr = initialAssignment;
            }
            
            if (typeof num === 'number' && Number.isFinite(num) && !isConcentration) {
                var state = { id: stateId, initial: num, title: title };
            } else {
                let substitutedExpr = _substitute_and_simplify(expr, this);

                state = { id: stateId, initial: renderExpression(substitutedExpr), title: title };
            }

            return { record: x, state };
        });

    // generate assignments list
    let unsortedAssignments = this.selectByInstanceOf('Record')
        .filter((x) => x.isRule || (x.instanceOf('Species') && !x.isAmount))
        .map((x) => {
            if (x.isRule) {
                let rawExpr = x.assignments['ode_'];
                var expr = rawExpr.substituteByDefinitions();
            } else {
                try {
                    expr = Expression.fromString(`${x.id}_amt_ / ${x.compartment}`);
                } catch (error) {
                    if (!(error instanceof HetaLevelError) || error.opt.diagnosticCode !== 'INVALID_EXPRESSION') throw error;
                    Object.assign(error.opt, {space: this.spaceName, id: x.id});
                    throw error;
                }
            }

            return [x.id, expr, x.title];
        });
    // add TimeScale as regular rule
    this.selectByInstanceOf('TimeScale')
        .filter((ts) => ts.id !== 't')
        .forEach((ts) => {
            let expr;
            try {
                expr = Expression.fromString(`${ts.slope} * t + ${ts.intercept}`);
            } catch (error) {
                if (!(error instanceof HetaLevelError) || error.opt.diagnosticCode !== 'INVALID_EXPRESSION') throw error;
                Object.assign(error.opt, {space: this.spaceName, id: ts.id});
                throw error;
            }
            unsortedAssignments.push([ts.id, expr, ts.title]);
            //console.log([ts.id, expr, ts.title])
        });
    let sortedAssignments = _sort_expressions_by_dependency(unsortedAssignments);
    let assignments = sortedAssignments.map(([id, expr, title]) => {
        return { id: id, rhs: renderODEExpression(expr), title: title };
    });

    let dynamic = statesInfo
        .filter(({ record }) => record.isDynamic)
        .map(({ record, state }) => {
            // stoichiometry
            let exprString = record.backReferences.map((ref) => {
                // Match the Julia exporter: Process rates for concentration species
                // are converted to rates of the amount used as the DynMS state.
                const rate = ref._process_.className === 'Process' && record.instanceOf('Species') && !record.isAmount
                    ? `${ref.process} * ${record.compartment}`
                    : ref.process;
                if (ref.stoichiometry === -1) {
                    return `- ${rate}`;
                } else if (ref.stoichiometry < 0) {
                    return `${ref.stoichiometry} * ${rate}`;
                } else if (ref.stoichiometry === 1) {
                    return `+ ${rate}`;
                } else if (ref.stoichiometry > 0) {
                    return `+ ${ref.stoichiometry} * ${rate}`;
                }
            }).join('');
            let expr;
            try {
                expr = Expression.fromString(exprString);
            } catch (error) {
                if (!(error instanceof HetaLevelError) || error.opt.diagnosticCode !== 'INVALID_EXPRESSION') throw error;
                Object.assign(error.opt, {space: this.spaceName, id: record.id});
                throw error;
            }

            return {
                ...state,
                derivative: renderODEExpression(expr),
                ...(record.ss ? { algebraic: true } : {})
            };
        });

    let static = statesInfo
        .filter(({ record }) => !record.isDynamic)
        .map(({ state }) => state);

    // events split by trigger type
    let timeEvents = [];
    let events = [];

    // actions handler
    let actionHandler = (record, switcherId) => {
        let isConcentration = record.instanceOf('Species') && !record.isAmount; 
        
        let action = {};
        let scopedAssignment = record.getAssignment(switcherId);
        if (isConcentration) {
            action.state = record.id + '_amt_';
            var expr = scopedAssignment.multiply(record.compartment);
        } else {
            action.state = record.id;
            expr = scopedAssignment;
        }
        action.rhs = renderExpression(expr.substituteByDefinitions());

        return action;
    };

    // implementing time events (switchers)
    this.selectByInstanceOf('TimeSwitcher')
        .forEach((switcher) => {
            let event = {};
            event.id = switcher.id;
            event.trigger = {};
            event.trigger.type = 'time';
            if (typeof switcher.start === 'string') {
                event.trigger.start = renderExpression(switcher.start);
            } else if (switcher.startObj?.num !== undefined) {
                event.trigger.start = switcher.startObj?.num;
            }
            if (typeof switcher.period === 'string') {
                event.trigger.period = renderExpression(switcher.period);
            } else {
                event.trigger.period = switcher.periodObj?.num;
            }
            if (typeof switcher.stop === 'string') {
                event.trigger.stop = renderExpression(switcher.stop);
            } else {
                event.trigger.stop = switcher.stopObj?.num;
            }
            if (switcher.priority !== undefined) {
                event.priority = renderExpression(switcher.priority.substituteByDefinitions());
            }

            event.actions = this.selectRecordsByContext(switcher.id)
                .filter((record) => !record.isRule)
                .map((record) => actionHandler(record, switcher.id));
            event.active = switcher.active;
            event.title = switcher.title;

            timeEvents.push(event);
        });

    // implementing continuous events (switchers)
    this.selectByInstanceOf('CSwitcher')
        .forEach((switcher) => {
            let event = {};
            event.id = switcher.id;
            let triggerRhs = switcher.trigger.substituteByDefinitions();
            event.trigger = {
                type: 'crossing',
                rhs: renderODEExpression(triggerRhs),
                // direction: 'up', // down
                detection: 'root', // step
                atStart: switcher.atStart
            };
            if (switcher.priority !== undefined) {
                event.priority = renderExpression(switcher.priority.substituteByDefinitions());
            }
            event.actions = this.selectRecordsByContext(switcher.id)
                .filter((record) => !record.isRule)
                .map((record) => actionHandler(record, switcher.id));
            event.active = switcher.active;
            event.title = switcher.title;

            events.push(event);
        });
    this.selectByInstanceOf('DSwitcher')
        .forEach((switcher) => {
            let event = {};
            event.id = switcher.id;
            let triggerRhs = switcher.trigger.substituteByDefinitions();
            event.trigger = {
                type: 'conditional',
                rhs: renderODEExpression(triggerRhs),
                //kind: 'conditional',
                // direction: 'up',
                detection: 'step',
                atStart: switcher.atStart
            };
            if (switcher.priority !== undefined) {
                event.priority = renderExpression(switcher.priority.substituteByDefinitions());
            }
            event.actions = this.selectRecordsByContext(switcher.id)
                .filter((record) => !record.isRule)
                .map((record) => actionHandler(record, switcher.id));
            event.active = switcher.active;
            event.title = switcher.title;

            events.push(event);
        });
    this.selectByInstanceOf('StopSwitcher')
        .forEach((switcher) => {
            let event = {};
            event.id = switcher.id;
            let triggerRhs = switcher.trigger.substituteByDefinitions();
            event.trigger = {
                type: 'conditional',
                rhs: renderODEExpression(triggerRhs),
                detection: 'step',
                atStart: true
            };
            if (switcher.priority !== undefined) {
                event.priority = renderExpression(switcher.priority.substituteByDefinitions());
            }
            event.actions = [];
            event.active = switcher.active;
            event.stopSimulation = true;
            event.title = switcher.title;

            events.push(event);
        });

    let observables = this.selectByInstanceOf('Record')
        .filter((x) => x.output)
        .map((x) => {
            return { symbol: x.id };
        });
    
    return {
        id: this.spaceName,
        timeVariable: { id: 't' },
        constants,
        dynamic,
        static,
        assignments,
        timeEvents,
        events,
        observables
    };
};

// TODO: add simplification maybe
/*
  Function for calculation of initial values for states depending on "constants" only.
  1. Find all dependency paths from constants to states
  2. Check for cycles in the dependency graph
  3. Substitute user defined functions
  4. Substitute constants into states and simplify expressions
  5. Return Expression object
*/
function _substitute_and_simplify(expr, namespace) {
    let noUserDefinedFunc = expr.substituteByDefinitions();
    let substitutedNode = _substitute(noUserDefinedFunc.exprParsed, namespace);

    return new Expression(substitutedNode);
}

// takes node return node
function _substitute(topNode, namespace) {
    return topNode.transform((node, path, parent) => {
        if (node.isSymbolNode && path !== 'fn') {
            if (node.name === 'pi' || node.name === 'e') return node;
            let componentObj = namespace.get(node.name);
            if (componentObj?.instanceOf('Record')) {
                if (!componentObj.isRule) {
                    let initialAssignment = componentObj.assignments['start_'];
                    let num = initialAssignment.num;
                    if (typeof num === 'number') { // for numbers
                        return new math.ConstantNode(num);
                    } else { // for expressions
                        return _substitute(initialAssignment.substituteByDefinitions().exprParsed, namespace);
                    }
                } else {
                    let odeAssignment = componentObj.assignments['ode_'];
                    return _substitute(odeAssignment.substituteByDefinitions().exprParsed, namespace);
                }
            }
        }

        // for the rest just return without changes
        return node;
    });
}

// exprs is an array of pairs [String, Expression]
function _sort_expressions_by_dependency(exprs = []) {
    let graph = new TopoSort();

    exprs.forEach(([id, expr]) => {
        graph.add(id, expr.dependOn());
    });

    // This check is for cycles in the graph
    // Actualy is is already checked in checkCircRecord, but just in case
    // Maybe later we will use only one check here or in checkCircRecord, not both
    try {
        var sortedGraph = graph.sort().reverse(); // independent should be at the beginning
    } catch(error) { // catch cycling
        if (error instanceof HetaLevelError || !Array.isArray(error?.circular)) throw error;
        let infoLine = error.circular
            .map((id) => `  ${id} ~ ${exprs.find(([exprId]) => exprId === id)[1].toString()};`)
            .join('\n');
        throw new HetaLevelError(
            `Circular dependency in expressions: \n` + infoLine,
            {diagnosticCode: 'CIRCULAR_RECORD_DEPENDENCY', circular: error.circular}
        );
    }

    let sorter = (a, b) => {
        return sortedGraph.indexOf(a[0]) - sortedGraph.indexOf(b[0]);
    };

    return exprs.sort(sorter);
}
