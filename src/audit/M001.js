function reportM001({container, logger}, {description = 'Species grouped by compartments', questions = []}) {
  const list = [];
  for (const [space, namespace] of container.namespaceStorage) {
    if (namespace.isAbstract) continue;

    const groups = new Map(namespace.selectByInstanceOf('Compartment').map(({id, title}) =>
      [id, {space, compartment: id, title, species: []}]
    ));
    for (const {id, title, compartment} of namespace.selectByInstanceOf('Species')) {
      if (!groups.has(compartment)) {
        groups.set(compartment, {space, compartment: compartment ?? null, species: []});
      }
      groups.get(compartment).species.push({id, title});
    }

    for (const group of groups.values()) {
      list.push({...group, count: group.species.length});
    }
  }

  const rows = list.map(({space, compartment, count, species}) =>
    `${space} / ${compartment ?? 'Unassigned'} (${count}): ${species.map(({id}) => id).join(', ') || '—'}`
  );
  const details = (rows.length ? rows : ['No compartments in concrete namespaces.']).join('\n');
  const summary = [...questions.map((question) => `- ${question}`), details].join('\n');
  logger.info(`[M001] ${description}: MANUAL\n${summary}`,
    {auditCode: 'M001', description, status: 'manual', questions, summary, details, list});
}

module.exports = reportM001;
