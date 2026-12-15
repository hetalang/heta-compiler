const auditChecks = require('./index');
const defaultConfig = require('./default-config.json');
const { validateAuditConfig } = require('./validate-config');
const checkGroups = [
  ['preflightChecks', {P001: require('./P001'), P002: require('./P002')}],
  ['automaticChecks', auditChecks]
];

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

  for (const [group, checks] of checkGroups) {
    const settings = {...defaultConfig[group], ...overrides[group]};
    for (const [id, check] of Object.entries(checks)) {
      if (!Object.hasOwn(settings, id)) continue;
      const config = settings[id];
      if (config.severity === 'ignore') {
        const description = config.description ? ` ${config.description}` : '';
        logger.info(`[${id}]${description}: SKIPPED`,
          {auditCode: id, status: 'skipped', summary: '', list: []});
      } else {
        check(builder, config, {overrides, checkGroups});
      }
    }
  }
}

module.exports = runAudit;
