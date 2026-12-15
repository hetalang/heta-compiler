function* modelIdentifiers(container) {
  for (const [space, namespace] of container.namespaceStorage) {
    yield {id: space, kind: 'namespace'};
    for (const {id, isCore} of namespace.values()) {
      if (!isCore) yield {id, kind: 'component', space};
    }
  }
  for (const {id, isCore} of container.unitDefStorage.values()) {
    if (!isCore) yield {id, kind: 'unit'};
  }
  for (const {id, isCore, arguments: args} of container.functionDefStorage.values()) {
    if (isCore) continue;
    yield {id, kind: 'function'};
    for (const argument of args ?? []) yield {id: argument, kind: 'function argument', functionId: id};
  }
  for (const {id, isCore} of container.scenarioStorage.values()) {
    if (!isCore) yield {id, kind: 'scenario'};
  }
}

function identifierLocation({id, kind, space, functionId}) {
  return [kind, space ?? functionId, id].filter(Boolean).join(' / ');
}

module.exports = {modelIdentifiers, identifierLocation};
