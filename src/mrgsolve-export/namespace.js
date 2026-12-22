const { Namespace } = require('../namespace');
require('./expression');

Namespace.prototype.getMrgsolveImage = function() {
  let { logger } = this.container;
  
  // $ODE uses SOLVERTIME; $MAIN and $TABLE use TIME.
  let image = this.makeDynMSModel({
    renderExpression: (expr) => ({
      expr: typeof expr === 'string' ? expr : expr.toCString(logger, {timeVariable: 'TIME'}),
      format: 'mrgsolve'
    }),
    renderODEExpression: (expr) => ({
      expr: typeof expr === 'string' ? expr : expr.toCString(logger, {timeVariable: 'SOLVERTIME'}),
      format: 'mrgsolve'
    }),
    renderNumber: (value) => value
  });

  // Check for events of type "conditional", "crossing"
  let eventsToCheck = image.events
    .filter((event) => ['conditional', 'crossing'].includes(event.trigger.type))
    .map((event) => event.id);
  if (eventsToCheck.length > 0) { 
    logger.warn(
      `Model "${this.spaceName}" has conditional or crossing events that may cause unstable mrgsolve results. Consider adjusting "delta" and "hmax".`,
      {diagnosticCode: 'MRGSOLVE_EVENT_STABILITY_RISK', space: this.spaceName, format: 'mrgsolve', events: eventsToCheck}
    );
  }

  // a specific dictionary required for "compartment" enumeration in mrgsolve
  // started from 1 for compatibility with mrgsolve
  image.dynamicStatesIndex = {};
  image.dynamic.forEach((state, i) => {
    image.dynamicStatesIndex[state.id] = i + 1;
  });
  // started from 10 to avoid conflicts with reserved numbers 0-4 in mrgsolve
  image.timeEventIndex = {};
  image.timeEvents.forEach((event, i) => {
    image.timeEventIndex[event.id] = i + 10;
  });

  return image;
};
