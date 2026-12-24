const childProcess = require('node:child_process');
const os = require('node:os');
const HetaLevelError = require('../heta-level-error');

function checkUrlsSync(urls, timeout = 5000, auditCode, requirePubMedRecord) {
  const failures = [];
  for (const url of urls) {
    const args = [
      '--disable', '--silent', '--show-error', '--location', '--globoff',
      '--proto', '=http,https', '--proto-redir', '=http,https',
      '--max-time', String(timeout / 1000), '--write-out', '\n%{http_code}'
    ];
    if (!requirePubMedRecord) args.push('--output', os.devNull);
    args.push('--url', url);
    const result = childProcess.spawnSync('curl', args, {
      encoding: 'utf8', windowsHide: true, maxBuffer: 10 * 1024 * 1024
    });
    if (result.error?.code === 'ENOENT') return null;
    if (result.error || result.status === null) {
      const reason = result.error?.message || `curl terminated with ${result.signal}`;
      throw new HetaLevelError(`${auditCode} could not check URLs: ${reason}`,
        {diagnosticCode: 'AUDIT_URL_CHECK_FAILED', auditCode});
    }
    if (result.status !== 0) {
      failures.push([url, result.status === 28 ? 'Request timed out' : (result.stderr.trim() || `curl exited with ${result.status}`)]);
      continue;
    }
    const separator = result.stdout.lastIndexOf('\n');
    const status = Number(result.stdout.slice(separator + 1).trim());
    if (separator < 0 || !Number.isInteger(status) || status < 100 || status > 599) {
      throw new HetaLevelError(`${auditCode} received an invalid response from curl`,
        {diagnosticCode: 'AUDIT_URL_CHECK_FAILED', auditCode});
    }
    if (status < 200 || status >= 300) {
      failures.push([url, `HTTP ${status}`]);
      continue;
    }
    if (requirePubMedRecord) {
      try {
        const pmid = new URL(url).searchParams.get('id');
        const data = JSON.parse(result.stdout.slice(0, separator));
        const record = data?.result?.[pmid];
        if (record?.uid !== pmid || record.error) {
          failures.push([url, 'PubMed did not return a record for this PMID']);
        }
      } catch (error) {
        failures.push([url, error.message]);
      }
    }
  }
  return failures;
}

module.exports = checkUrlsSync;
