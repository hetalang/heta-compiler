const childProcess = require('node:child_process');
const path = require('node:path');
const HetaLevelError = require('../heta-level-error');

function checkUrlsSync(urls, timeout = 5000, auditCode, requirePubMedRecord) {
  if (!urls.length) return [];
  const worker = path.join(__dirname, 'check-urls.js');
  const result = childProcess.spawnSync(process.execPath, [worker], {
    input: JSON.stringify({urls, timeout, requirePubMedRecord}),
    encoding: 'utf8',
    windowsHide: true
  });
  if (result.error || result.status !== 0) {
    const reason = result.error?.message || result.stderr.trim() || `worker exited with ${result.signal || result.status}`;
    throw new HetaLevelError(`${auditCode} could not check URLs: ${reason}`, {auditCode});
  }
  return JSON.parse(result.stdout);
}

module.exports = checkUrlsSync;
