function logUnavailable(logger, {auditCode, description, severity, summary, ...details}) {
  logger.log(severity,
    `[${auditCode}] ${description}: SKIPPED\n${summary}`,
    {auditCode, description, status: 'skipped', summary, list: [], ...details});
}

module.exports = logUnavailable;
