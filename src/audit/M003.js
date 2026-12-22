function collectChains(namespace, record, chain, active, chains) {
  for (const id of record.assignments.ode_.dependOn()) {
    if (active.has(id)) continue;
    const dependency = namespace.get(id);
    if (!dependency) continue;

    chain.push(id);
    if (dependency.instanceOf('Species') || dependency.instanceOf('Const')) {
      chains.push([...chain]);
    } else if (dependency.instanceOf('Record') && dependency.assignments.ode_) {
      active.add(id);
      collectChains(namespace, dependency, chain, active, chains);
      active.delete(id);
    }
    chain.pop();
  }
}

function reportM003({container, logger}, {description = 'Component dependency chains', questions = []}) {
  const list = [];
  for (const [space, namespace] of container.namespaceStorage) {
    for (const reaction of namespace.selectByInstanceOf('Reaction')) {
      const {id} = reaction;
      const rate = reaction.assignments.ode_;
      const chains = [];
      if (rate) collectChains(namespace, reaction, [id], new Set([id]), chains);
      const depth = chains.reduce((max, chain) => Math.max(max, chain.length - 1), 0);
      list.push({space, id, path: 'assignments.ode_', expression: rate?.toString() ?? null, depth, chains});
    }
  }

  const rows = list.map(({space, id, expression, depth, chains}) => {
    if (expression === null) return `${space} / ${id}: No rate expression.`;
    if (!chains.length) return `${space} / ${id}: No Species or Const dependencies.`;
    const dependencies = chains.map((chain) => chain.slice(1).join(' → ')).join(', ');
    return `${space} / ${id} (depth ${depth}): ${dependencies}`;
  });
  const details = (rows.length ? rows : ['No reactions.']).join('\n');
  const summary = [...questions.map((question) => `- ${question}`), details].join('\n');
  logger.info(`[M003] ${description}: MANUAL\n${summary}`,
    {auditCode: 'M003', description, status: 'manual', questions, summary, details, list});
}

module.exports = reportM003;
