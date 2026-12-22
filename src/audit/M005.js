function reportM005({container, logger}, {description = 'Model units summary', questions = []}) {
  const list = [];
  for (const [space, namespace] of container.namespaceStorage) {
    const groups = new Map();
    for (const component of namespace.selectByInstanceOf('_Size')) {
      const {id, className} = component;
      const units = component.units ?? null;
      const quantity = component.instanceOf('Species')
        ? (component.isAmount ? 'amount' : 'concentration')
        : null;
      const key = JSON.stringify([className, quantity, units]);
      if (!groups.has(key)) groups.set(key, {space, className, quantity, units, components: []});
      const entry = quantity ? {id, compartment: component.compartment ?? null} : {id};
      groups.get(key).components.push(entry);
    }

    for (const group of groups.values()) {
      list.push({...group, count: group.components.length});
    }
  }

  const rows = list.map(({space, className, quantity, units, count, components}) => {
    const type = quantity ? `${className} [${quantity}]` : className;
    return `${space} / ${type} / ${units ?? 'no units'} (${count}): ${components.map(({id}) => id).join(', ')}`;
  });
  const details = (rows.length ? rows : ['No model components with unit declarations to review.']).join('\n');
  const summary = [...questions.map((question) => `- ${question}`), details].join('\n');
  logger.info(`[M005] ${description}: MANUAL\n${summary}`,
    {auditCode: 'M005', description, status: 'manual', questions, summary, details, list});
}

module.exports = reportM005;
