const linterChecks = require('./index');
const { validateLinterConfig } = require('./validate-config');

function runLinter(builder, lintConfig) {
  const {logger} = builder;
  if (logger.hasErrors) {
    logger.warn('Audit skipped because of compilation errors.');
    return;
  }

  const errors = validateLinterConfig(lintConfig);
  if (errors.length > 0) {
    for (const {message, ...details} of errors) {
      logger.error(`Invalid linter configuration: ${message}.`,
        {checkId: 'linter-config-valid', ...details});
    }
    return;
  }

  for (const [id, check] of Object.entries(linterChecks)) {
    if (!Object.hasOwn(lintConfig.automaticChecks, id)) continue;
    const config = lintConfig.automaticChecks[id];
    if (config.severity === 'ignore') {
      const description = config.description ? ` ${config.description}` : '';
      logger.info(`[${id}]${description}: SKIPPED`,
        {auditCode: id, status: 'skipped', summary: '', list: []});
    } else {
      check(builder, config);
    }
  }
}

module.exports = runLinter;
