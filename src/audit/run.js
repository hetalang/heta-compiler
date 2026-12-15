const auditChecks = require('./index');
const defaultConfig = require('./default-config.json');
const { validateAuditConfig } = require('./validate-config');

function runAudit(builder, overrides = {}) {
  const {logger} = builder;
  if (logger.hasErrors) {
    logger.warn('Audit skipped because of compilation errors.');
    return;
  }

  const errors = validateAuditConfig(overrides);
  if (errors.length > 0) {
    for (const {message, ...details} of errors) {
      logger.error(`Invalid audit configuration: ${message}.`,
        {checkId: 'audit-config-valid', ...details});
    }
    return;
  }

  for (const id of Object.keys(overrides.automaticChecks ?? {})) {
    if (Object.hasOwn(auditChecks, id)) continue;
    const path = `automaticChecks.${id}`;
    logger.warn(`Unknown audit check "${id}" at "${path}".`,
      {diagnosticCode: 'AUDIT_CONFIG_UNKNOWN_CHECK', path, checkId: id});
  }

  const auditConfig = {
    ...defaultConfig,
    ...overrides,
    preflightChecks: {...defaultConfig.preflightChecks, ...overrides.preflightChecks},
    automaticChecks: {...defaultConfig.automaticChecks, ...overrides.automaticChecks},
    manualChecks: {...defaultConfig.manualChecks, ...overrides.manualChecks}
  };
  for (const [id, check] of Object.entries(auditChecks)) {
    if (!Object.hasOwn(auditConfig.automaticChecks, id)) continue;
    const config = auditConfig.automaticChecks[id];
    if (config.severity === 'ignore') {
      const description = config.description ? ` ${config.description}` : '';
      logger.info(`[${id}]${description}: SKIPPED`,
        {auditCode: id, status: 'skipped', summary: '', list: []});
    } else {
      check(builder, config);
    }
  }
}

module.exports = runAudit;
