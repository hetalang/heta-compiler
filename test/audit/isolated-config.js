const defaults = require('../../src/audit/default-config.json');

function isolatedConfig(config) {
  const ignored = Object.fromEntries(Object.keys(defaults.automaticChecks)
    .map((id) => [id, {severity: 'ignore', options: {}}]));
  return {...config, automaticChecks: {...ignored, ...config.automaticChecks}};
}

module.exports = isolatedConfig;
