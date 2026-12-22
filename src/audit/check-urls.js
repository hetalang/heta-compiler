const { readFileSync } = require('node:fs');

async function checkUrls({urls, timeout, requirePubMedRecord}) {
  const failures = [];
  for (const url of urls) {
    const signal = AbortSignal.timeout(timeout);
    try {
      const response = await fetch(url, {redirect: 'follow', signal});
      if (response.ok && requirePubMedRecord) {
        const pmid = new URL(url).searchParams.get('id');
        const data = await response.json();
        const record = data?.result?.[pmid];
        if (record?.uid !== pmid || record.error) {
          failures.push([url, 'PubMed did not return a record for this PMID']);
        }
      } else {
        if (response.body) void response.body.cancel().catch(() => {});
        if (!response.ok) failures.push([url, `HTTP ${response.status}`]);
      }
    } catch (error) {
      const reason = signal.aborted ? 'Request timed out' : (error.cause?.message || error.message);
      failures.push([url, reason]);
    }
  }
  return failures;
}

checkUrls(JSON.parse(readFileSync(0, 'utf8'))).then((failures) => {
  process.stdout.write(JSON.stringify(failures));
});
