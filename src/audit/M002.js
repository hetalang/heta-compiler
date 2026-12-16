function reportM002({container, logger}, {description = 'Reaction modifiers and their compartments', questions = []}) {
  const list = [];
  for (const [space, namespace] of container.namespaceStorage) {
    for (const reaction of namespace.selectByInstanceOf('Reaction')) {
      const location = ({target}) => ({
        id: target,
        compartment: namespace.get(target)?.compartment ?? null
      });
      list.push({
        space,
        id: reaction.id,
        compartment: reaction.compartment ?? null,
        reversible: reaction.reversible,
        reactants: reaction.actors.filter(({stoichiometry}) => stoichiometry < 0).map(location),
        products: reaction.actors.filter(({stoichiometry}) => stoichiometry > 0).map(location),
        modifiers: reaction.modifiers.map(location)
      });
    }
  }

  const formatSpecies = (species, separator) =>
    species.map(({id, compartment}) => compartment ? `${id} [${compartment}]` : id).join(separator) || '—';
  const rows = list.map(({space, id, compartment, reversible, reactants, products, modifiers}) =>
    `${space} / ${id}${compartment ? ` [${compartment}]` : ''}: ` +
    `${formatSpecies(reactants, ' + ')} ${reversible ? '↔' : '→'} ${formatSpecies(products, ' + ')}\n` +
    `  modifiers: ${formatSpecies(modifiers, ', ')}`
  );
  const details = (rows.length ? rows : ['No reactions.']).join('\n');
  const summary = [...questions.map((question) => `- ${question}`), details].join('\n');
  logger.info(`[M002] ${description}: MANUAL\n${summary}`,
    {auditCode: 'M002', description, status: 'manual', questions, summary, details, list});
}

module.exports = reportM002;
