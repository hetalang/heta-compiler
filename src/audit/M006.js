function reportM006({container, logger}, {
  description = 'Model structure summary by namespaces and component classes',
  questions = []
}) {
  const list = [];
  for (const [space, namespace] of container.namespaceStorage) {
    const groups = new Map();
    for (const {id, className} of namespace.values()) {
      if (!groups.has(className)) groups.set(className, []);
      groups.get(className).push(id);
    }

    const classes = Array.from(groups, ([className, ids]) => ({className, count: ids.length, ids}));
    list.push({space, type: namespace.isAbstract ? 'abstract' : 'concrete', count: namespace.size, classes});
  }

  const rows = list.flatMap(({space, type, count, classes}) => [
    `${space} [${type}] (${count})`,
    ...classes.map(({className, count, ids}) => `  ${className} (${count}): ${ids.join(', ')}`)
  ]);
  const details = (rows.length ? rows : ['No namespaces.']).join('\n');
  const summary = [...questions.map((question) => `- ${question}`), details].join('\n');
  logger.info(`[M006] ${description}: MANUAL\n${summary}`,
    {auditCode: 'M006', description, status: 'manual', questions, summary, details, list});
}

module.exports = reportM006;
