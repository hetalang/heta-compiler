const logUnavailable = require('./log-unavailable');
const {integerStoichiometry} = require('./stoichiometry');
const isFeasible = require('./flux-feasibility');

function reportM008({container, logger}, {description = 'Structurally blocked steady-state flux directions', questions = []}) {
  const list = [];
  for (const [space, namespace] of container.namespaceStorage) {
    if (namespace.isAbstract) continue;
    const records = namespace.selectByInstanceOf('Record').filter((record) => record.isDynamic);
    const indices = new Map(records.map((record, index) => [record, index]));
    const processes = [];
    for (const process of namespace.selectByInstanceOf('Process')) {
      const actors = process.actors.filter(({targetObj}) => indices.has(targetObj));
      if (actors.some(({stoichiometry}) => !Number.isFinite(stoichiometry))) {
        logUnavailable(logger, {auditCode: 'M008', description, severity: 'info',
          summary: `${space} / ${process.id}: Nonfinite stoichiometric coefficient.`});
        return;
      }
      const forward = integerStoichiometry(actors, indices);
      if (forward.every((value) => value === 0n)) continue;
      processes.push({
        id: process.id,
        reversible: process.reversible !== false,
        forward,
        reverse: forward.map((value) => -value)
      });
    }

    for (const process of processes) {
      // Remove both directions of the tested flux before fixing its net value.
      const columns = processes.filter((other) => other !== process)
        .flatMap(({forward, reverse, reversible}) => reversible ? [forward, reverse] : [forward]);
      const blockedDirections = [];
      if (!isFeasible(columns, process.reverse)) blockedDirections.push('forward');
      if (process.reversible && !isFeasible(columns, process.forward)) blockedDirections.push('reverse');
      if (!blockedDirections.length) continue;
      const blocked = blockedDirections.length === (process.reversible ? 2 : 1);
      const reason = blocked
        ? 'Net flux must be zero at steady state.'
        : `The ${blockedDirections[0]} direction cannot carry net flux at steady state.`;
      list.push({space, id: process.id, reversible: process.reversible, blocked, blockedDirections, reason});
    }
  }

  const rows = list.map(({space, id, reversible, reason}) =>
    `${space} / ${id} (${reversible ? 'reversible' : 'irreversible'}): ${reason}`);
  const details = [
    'Based on net stoichiometry of dynamic states and declared reversibility for continuous processes between events.',
    ...(rows.length ? rows : ['No structurally blocked flux directions found.'])
  ].join('\n');
  const summary = [...questions.map((question) => `- ${question}`), details].join('\n');
  logger.info(`[M008] ${description}: MANUAL\n${summary}`,
    {auditCode: 'M008', description, status: 'manual', questions, summary, details, list});
}

module.exports = reportM008;
