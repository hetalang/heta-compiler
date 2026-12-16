const levelMarkers = {info: '+', warn: ' ', error: '-', crit: '-'};

function verbatim(text) {
  return text.replace(/^/gm, '    ');
}

function codeBlock(text) {
  const longestRun = (text.match(/`+/g) ?? []).reduce((length, run) => Math.max(length, run.length), 2);
  const fence = '`'.repeat(longestRun + 1);
  return `${fence}\n${text}\n${fence}`;
}

function renderCheck({level, opt}) {
  const {auditCode, description, status, questions, summary, details} = opt;
  const title = description ? `${auditCode} — ${description.replace(/\s+/g, ' ')}` : auditCode;
  const marker = status === 'manual' ? ' ' : (levelMarkers[level] ?? ' ');
  const sections = [`## [${marker}] ${title}`];

  if (questions?.length) {
    sections.push(questions.map((question) => `- ${question.replace(/\r?\n/g, '\n  ')}`).join('\n'));
  }
  sections.push(`Check: ${status.toUpperCase()}`, `Severity: ${level}`);
  if (details) {
    sections.push(codeBlock(details));
  } else if (summary) {
    sections.push(summary);
  }
  return sections.join('\n\n');
}

function renderOverview(events, metadata = {}) {
  const counts = {pass: 0, fail: 0, skipped: 0, manual: 0};
  for (const {opt} of events) {
    if (opt?.auditCode && Object.hasOwn(counts, opt.status)) counts[opt.status]++;
  }
  const hasErrors = events.some(({level}) => level === 'error' || level === 'crit');
  let status = 'SKIPPED';
  if (hasErrors || counts.fail) status = 'FAIL';
  else if (counts.manual) status = 'MANUAL REVIEW REQUIRED';
  else if (counts.pass) status = 'PASS';

  const groups = [
    [
      `Checks: ${counts.pass} passed, ${counts.fail} failed, ${counts.skipped} skipped, ${counts.manual} manual`,
      `Started at (UTC): ${metadata.startedAt ?? '—'}`,
      `Heta Compiler version: ${metadata.compilerVersion ?? '—'}`
    ],
    [
      `Audit configuration ID: ${metadata.configId ?? '—'}`,
      `Audit configuration path: ${metadata.configPath ?? '—'}`,
      `Audit configuration hash (SHA-256): ${metadata.configHash ?? '—'}`
    ],
    [
      `Platform ID: ${metadata.platformId ?? '—'}`,
      `Platform version: ${metadata.platformVersion ?? '—'}`,
      `Platform hash (SHA-256): ${metadata.platformHash ?? '—'}`
    ]
  ];
  const lists = groups.map((lines) => lines.map((line) => `- ${line}`).join('\n'));
  return `Overall status: **${status}**\n\n${lists.join('\n\n<!-- -->\n\n')}`;
}

function renderAuditReport(events) {
  const checks = [];
  const messages = [];
  let metadata;
  for (const event of events) {
    if (event.opt?.auditRun) {
      metadata = event.opt.auditRun;
    } else if (event.opt?.auditCode && event.opt.status) {
      checks.push(renderCheck(event));
    } else if (!event.opt?.auditFinished && event.level !== 'info') {
      messages.push(`[${event.level}] ${event.msg}`);
    }
  }
  if (messages.length) {
    checks.push(`## Audit log\n\n${verbatim(messages.join('\n'))}`);
  }
  return ['# Audit report', renderOverview(events, metadata), ...checks].join('\n\n') + '\n';
}

module.exports = renderAuditReport;
