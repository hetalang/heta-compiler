const { ajv } = require('../ajv');
const { Component } = require('../core/component');
const HetaLevelError = require('../heta-level-error');
const { _parsePath } = require('../utils');
const { validateOptions } = require('./utils');
const checkUrlsSync = require('./check-urls-sync');
const logUnavailable = require('./log-unavailable');

const validate = ajv.compile({
  type: 'object',
  required: ['path'],
  additionalProperties: false,
  properties: {
    path: {type: 'string', pattern: '\\S'},
    timeout: {type: 'integer', minimum: 1, maximum: 2147483647}
  }
});

function checkReferenceField({container, logger}, {options, description, severity}, {auditCode, label, resolverUrl, requirePubMedRecord}) {
  const error = validateOptions(validate, options);
  if (error) {
    const {message, ...details} = error;
    throw new HetaLevelError(
      `Invalid options for check ${auditCode}: ${message}`,
      {diagnosticCode: 'AUDIT_CHECK_INVALID_OPTIONS', auditCode, ...details}
    );
  }
  let parts;
  try {
    parts = _parsePath(options.path);
  } catch {
    parts = [];
  }
  if (!parts.length || options.path.split('.').some((part) => part === '')) {
    throw new HetaLevelError(
      `Invalid options for check ${auditCode}: "options.path" must be a valid path.`,
      {diagnosticCode: 'AUDIT_CHECK_INVALID_OPTIONS', auditCode, path: 'options.path'}
    );
  }

  const list = [];
  const urls = new Map();
  for (const [space, namespace] of container.namespaceStorage) {
    for (const component of namespace.values()) {
      if (!(component instanceof Component)) continue;
      const value = parts.reduce((current, key) =>
        current != null && Object.hasOwn(current, key) ? current[key] : undefined, component);
      if (value == null) continue;
      const values = Array.isArray(value) ? value : [value];
      values.forEach((identifier, index) => {
        const path = Array.isArray(value) ? `${options.path}[${index}]` : options.path;
        const location = {space, id: component.id, path};
        const url = resolverUrl(identifier);
        if (!url) {
          list.push({[label.toLowerCase()]: identifier, reason: `Invalid ${label}`, locations: [location]});
          return;
        }
        if (!urls.has(url)) urls.set(url, []);
        urls.get(url).push(location);
      });
    }
  }
  const failures = checkUrlsSync([...urls.keys()], options.timeout, auditCode, requirePubMedRecord);
  if (failures === null) {
    const invalid = list.map((item) => `${String(item[label.toLowerCase()])}: ${item.reason} (${item.locations.map(({space, id, path}) => `${space} / ${id} / ${path}`).join(', ')})`);
    logUnavailable(logger, {auditCode, description, severity: 'warn',
      summary: ['curl is not available; URLs were not checked.', ...invalid].join('\n'), list});
    return;
  }
  for (const [url, reason] of failures) {
    list.push({url, reason, locations: urls.get(url)});
  }
  const status = list.length ? 'fail' : 'pass';
  const summary = list.map(({url, reason, locations, ...item}) =>
    `${url ?? String(item[label.toLowerCase()])}: ${reason} (${locations.map(({space, id, path}) => `${space} / ${id} / ${path}`).join(', ')})`
  ).join('\n');
  logger.log(status === 'fail' ? severity : 'info',
    `[${auditCode}] ${description}: ${status.toUpperCase()}` + (summary ? `\n${summary}` : ''),
    {auditCode, description, status, summary, list});
}

module.exports = checkReferenceField;
