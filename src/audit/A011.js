const MarkdownIt = require('markdown-it');
const { ajv } = require('../ajv');
const { Component } = require('../core/component');
const HetaLevelError = require('../heta-level-error');
const { _parsePath } = require('../utils');
const { validateOptions, validatePaths } = require('./utils');
const checkUrlsSync = require('./check-urls-sync');
const logUnavailable = require('./log-unavailable');

const markdown = new MarkdownIt({linkify: true});
const validate = ajv.compile({
  type: 'object',
  required: ['paths'],
  additionalProperties: false,
  properties: {
    paths: {type: 'array', minItems: 1, items: {type: 'string', pattern: '\\S'}},
    timeout: {type: 'integer', minimum: 1, maximum: 2147483647}
  }
});

function collectUrls(value, location, urls, ancestors = new Set()) {
  if (typeof value === 'string') {
    for (const block of markdown.parse(value, {})) {
      const tokens = block.children || [];
      for (const [index, token] of tokens.entries()) {
        if (token.type !== 'link_open' && token.type !== 'image') continue;
        const href = token.attrGet(token.type === 'image' ? 'src' : 'href');
        if (!/^https?:\/\//i.test(href)) continue;
        if (token.markup === 'linkify' && !/^https?:\/\//i.test(tokens[index + 1]?.content)) continue;
        if (!urls.has(href)) urls.set(href, new Map());
        urls.get(href).set(JSON.stringify(location), location);
      }
    }
    return;
  }
  if (value === null || typeof value !== 'object' || ancestors.has(value)) return;
  ancestors.add(value);
  for (const [key, child] of Object.entries(value)) {
    const suffix = Array.isArray(value) ? `[${key}]` : `.${key}`;
    collectUrls(child, {...location, path: location.path + suffix}, urls, ancestors);
  }
  ancestors.delete(value);
}

function checkA011({container, logger}, {options, description, severity}) {
  const schemaError = validateOptions(validate, options);
  const error = schemaError || validatePaths(options.paths, 'options.paths');
  if (error) {
    const {message, ...details} = error;
    throw new HetaLevelError(
      `Invalid options for check A011: ${message}`,
      {diagnosticCode: 'AUDIT_CHECK_INVALID_OPTIONS', auditCode: 'A011', ...details}
    );
  }

  const paths = options.paths.map((path) => ({path, parts: _parsePath(path)}));
  const urls = new Map();
  for (const [space, namespace] of container.namespaceStorage) {
    for (const component of namespace.values()) {
      if (!(component instanceof Component)) continue;
      for (const {path, parts} of paths) {
        const value = parts.reduce((current, key) =>
          current != null && Object.hasOwn(current, key) ? current[key] : undefined, component);
        collectUrls(value, {space, id: component.id, path}, urls);
      }
    }
  }

  const failures = checkUrlsSync([...urls.keys()], options.timeout, 'A011');
  if (failures === null) {
    logUnavailable(logger, {auditCode: 'A011', description, severity: 'warn', summary: 'curl is not available; URLs were not checked.'});
    return;
  }
  const list = failures.map(([url, reason]) => ({url, reason, locations: [...urls.get(url).values()]}));
  const status = list.length ? 'fail' : 'pass';
  const summary = list.map(({url, reason, locations}) =>
    `${url}: ${reason} (${locations.map(({space, id, path}) => `${space} / ${id} / ${path}`).join(', ')})`
  ).join('\n');
  logger.log(status === 'pass' ? 'info' : severity,
    `[A011] ${description}: ${status.toUpperCase()}` + (summary ? `\n${summary}` : ''),
    {auditCode: 'A011', description, status, summary, list});
}

module.exports = checkA011;
