const {sha256} = require('js-sha256');
const {version: compilerVersion} = require('../../package.json');
const auditChecks = require('./index');
const defaultConfig = require('./default-config.json');
const { validateAuditConfig } = require('./validate-config');
const manualChecks = {
  M001: require('./M001'),
  M002: require('./M002'),
  M003: require('./M003'),
  M004: require('./M004'),
  M005: require('./M005'),
  M006: require('./M006'),
  M007: require('./M007'),
  M008: require('./M008')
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
  const config = errors.length ? undefined : {
    ...defaultConfig,
    ...overrides,
    preflightChecks: {...defaultConfig.preflightChecks, ...overrides.preflightChecks},
    automaticChecks: {...defaultConfig.automaticChecks, ...overrides.automaticChecks},
    manualChecks: {...defaultConfig.manualChecks, ...overrides.manualChecks}
  };
  const platformHash = builder.container.defaultLogs.findLast(({opt}) => opt?.platformHash)?.opt.platformHash;
  logger.info('Audit started.', {
    auditRun: {
      startedAt: new Date().toISOString(),
      platformId: builder.id,
      platformVersion: builder.version,
      platformHash,
      compilerVersion,
      configId: config?.id,
      configPath: builder.auditConfig,
      configHash: config && sha256(JSON.stringify(config))
    }
  });
  if (errors.length > 0) {
    for (const {message, ...details} of errors) {
      logger.error(`Invalid audit configuration: ${message}.`,
        {checkId: 'audit-config-valid', ...details});
    }
    return;
  }

  const buildErrors = builder.container.hetaErrors();
  for (const [group, checks] of checkGroups) {
    const settings = config[group];
    for (const [id, check] of Object.entries(checks)) {
      if (!Object.hasOwn(settings, id)) continue;
      const rule = settings[id];
      if (rule.severity === 'ignore') {
        const {description} = rule;
        logger.info(`[${id}]${description ? ` ${description}` : ''}: SKIPPED`,
          {auditCode: id, description, status: 'skipped', summary: '', list: []});
      } else {
        check(builder, rule, {overrides, checkGroups, buildErrors});
      }
    }
  }

  for (const [id, report] of Object.entries(manualChecks)) {
    if (config.manualChecks[id]?.enabled) report(builder, config.manualChecks[id]);
  }
}

module.exports = runAudit;
