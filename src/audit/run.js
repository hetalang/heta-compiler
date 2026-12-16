const auditChecks = require('./index');
const defaultConfig = require('./default-config.json');
const { validateAuditConfig } = require('./validate-config');
const manualChecks = {
  M001: require('./M001'),
  M002: require('./M002'),
  M003: require('./M003'),
  M004: require('./M004'),
  M005: require('./M005'),
  M006: require('./M006')
};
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

  const buildErrors = builder.container.hetaErrors();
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
        check(builder, config, {overrides, checkGroups, buildErrors});
      }
    }
  }

  const manualSettings = {...defaultConfig.manualChecks, ...overrides.manualChecks};
  for (const [id, report] of Object.entries(manualChecks)) {
    if (manualSettings[id]?.enabled) report(builder, manualSettings[id]);
  }
}

module.exports = runAudit;
