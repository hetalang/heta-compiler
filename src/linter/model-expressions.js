function* modelExpressions(container) {
  for (const [space, namespace] of container.namespaceStorage) {
    for (const {id, isCore, assignments, trigger} of namespace.values()) {
      if (isCore) continue;
      for (const [scope, expression] of Object.entries(assignments ?? {})) {
        yield {space, id, path: `assignments.${scope}`, expression};
      }
      if (trigger) yield {space, id, path: 'trigger', expression: trigger};
    }
  }
  for (const {id, isCore, math} of container.functionDefStorage.values()) {
    if (!isCore && math) yield {id, path: 'math', expression: math};
  }
}

module.exports = modelExpressions;
