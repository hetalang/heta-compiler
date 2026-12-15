const auditChecks = require('./index');
const { validateAuditConfig } = require('./validate-config');

function runAudit(builder, auditConfig) {
  const {logger} = builder;
  if (logger.hasErrors) {
    logger.warn('Audit skipped because of compilation errors.');
    return;
  }

  const errors = validateAuditConfig(auditConfig);
  if (errors.length > 0) {
    for (const {message, ...details} of errors) {
      logger.error(`Invalid audit configuration: ${message}.`,
        {checkId: 'audit-config-valid', ...details});
    }
    return;
  }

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
