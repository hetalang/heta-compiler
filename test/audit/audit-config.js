/* global describe, it, beforeEach, afterEach */
const { expect } = require('chai');
const {createHash} = require('node:crypto');
const isolatedConfig = require('./isolated-config');
const { spawnSync } = require('child_process');
const fs = require('fs-extra');
const os = require('os');
const path = require('path');
const YAML = require('js-yaml');
const { Builder } = require('../../src');
const { validateAuditConfig } = require('../../src/audit/validate-config');
const defaultConfig = require('../../src/audit/default-config.json');
const HetaLevelError = require('../../src/heta-level-error');

const cli = path.resolve(__dirname, '../../bin/heta-build.js');
const validConfig = `id: example-audit
automaticChecks:
  A002:
    description: Check selected platform fields
    severity: info
    options:
      paths: [id, version]
  A021:
    description: Check selected component fields
    severity: info
    options:
      Const: [title, aux.doi]
manualChecks: {}
`;

describe('CLI audit configuration', () => {
  let directory;
  beforeEach(() => {
    directory = fs.mkdtempSync(path.join(os.tmpdir(), 'heta-audit-config-'));
    fs.writeFileSync(path.join(directory, 'platform.yml'), 'id: example\n');
    fs.writeFileSync(path.join(directory, 'index.heta'), 'k @Const = 1;');
  });
  afterEach(() => fs.removeSync(directory));

  function run(...args) {
    return spawnSync(process.execPath, [cli, directory, '--skip-updates', '--log-format=json', ...args], {encoding: 'utf8'});
  }

  function writeIsolatedConfig(file, yaml) {
    fs.writeFileSync(file, YAML.dump(isolatedConfig(YAML.load(yaml))));
  }

  it('builds without reading the CLI audit configuration path unless --audit is set', () => {
    fs.writeFileSync(path.join(directory, 'platform.yml'), 'id: example\nauditConfig: platform-audit.yml\n');
    const result = run('--audit-config=custom.yml', '--log-mode=always');
    expect(result.status, result.stdout + result.stderr).to.equal(0);
    expect(result.stdout).to.include('Compilation finished with SUCCESS!');
    expect(result.stdout).not.to.include('Reading audit configuration file');
    const events = fs.readJsonSync(path.join(directory, 'build.log'));
    expect(events.some(({opt}) => opt?.auditCode)).to.equal(false);
  });

  it('uses the built-in profile when --audit is given without a configured path', () => {
    const result = run('--audit', '--log-mode=always');
    expect(result.status, result.stdout + result.stderr).to.equal(0);
    expect(result.stdout).not.to.include('Reading audit configuration file');
    const events = fs.readJsonSync(path.join(directory, 'build.log'));
    const failedCheck = events.find(({opt}) => opt?.auditCode === 'A001');
    expect(failedCheck.level).to.equal('info');
    expect(failedCheck.opt.status).to.equal('fail');
    const report = fs.readFileSync(path.join(directory, 'audit-report.md'), 'utf8');
    const metadata = events.find(({opt}) => opt?.auditRun).opt.auditRun;
    const hash = createHash('sha256').update(JSON.stringify(defaultConfig)).digest('hex');
    expect(metadata.configHash).to.equal(hash);
    expect(metadata.platformHash).to.equal(events.find(({opt}) => opt?.platformHash).opt.platformHash);
    expect(report).to.match(/^# Audit report\n\nOverall status: \*\*FAIL\*\*\n\n- Checks: /);
    expect(report).to.include([
      `- Started at (UTC): ${metadata.startedAt}`,
      `- Heta Compiler version: ${metadata.compilerVersion}`,
      '',
      '<!-- -->',
      '',
      '- Audit configuration ID: heta-default-audit',
      '- Audit configuration path: —',
      `- Audit configuration hash (SHA-256): ${hash}`,
      '',
      '<!-- -->',
      '',
      '- Platform ID: example',
      '- Platform version: —',
      `- Platform hash (SHA-256): ${metadata.platformHash}`
    ].join('\n'));
    expect(report).not.to.include('Model version');
    expect(report).not.to.include('## Audit log').and.not.to.include('Audit finished with ERRORS!');
    expect(report).to.match(/## \[\+\] P001 — [^\n]+\n\nCheck: PASS\n\nSeverity: info/);
    expect(report).to.include('\n\n## [+] P002 — ');
    expect(report).to.match(/## \[\+\] A001 — [^\n]+\n\nCheck: FAIL\n\nSeverity: info\n\n\S/);
    expect(report).to.match(/## \[ \] M001 — [^\n]+\n\n- [^\n]+(?:\n- [^\n]+)*\n\nCheck: MANUAL\n\nSeverity: info\n\n```\n[^\n]+\n```/);
    expect(report).not.to.include('\n---\n').and.not.to.include('### Details').and.not.to.include('### Questions');
  });

  it('uses the built-in profile for rules omitted from a partial file', () => {
    fs.writeFileSync(path.join(directory, 'platform.yml'), 'id: example\nversion: 1.0.0\n');
    fs.writeFileSync(path.join(directory, 'partial.yml'), `automaticChecks:
  A002:
    description: Only require an ID
    severity: error
    options:
      paths: [id]
  A003:
    severity: ignore
    options: {}
`);
    const result = run('--audit', '--audit-config=partial.yml', '--log-mode=always');
    const events = fs.readJsonSync(path.join(directory, 'build.log'));
    const byCode = (code) => events.find(({opt}) => opt?.auditCode === code);
    const overrides = YAML.load(fs.readFileSync(path.join(directory, 'partial.yml'), 'utf8'));
    const effectiveConfig = {...defaultConfig, automaticChecks: {...defaultConfig.automaticChecks, ...overrides.automaticChecks}};
    const metadata = events.find(({opt}) => opt?.auditRun).opt.auditRun;
    expect(metadata).to.include({platformId: 'example', platformVersion: '1.0.0', configPath: 'partial.yml'});
    expect(metadata.configHash).to.equal(createHash('sha256').update(JSON.stringify(effectiveConfig)).digest('hex'));
    expect(byCode('A002').msg).to.equal('[A002] Only require an ID: PASS');
    expect(byCode('A003').msg).to.equal('[A003]: SKIPPED');
    expect(byCode('A004').opt.status).to.equal('fail');
    expect(byCode('A004').level).to.equal('info');
    expect(result.status).to.equal(0);
  });

  it('uses the default profile when Builder.audit is called without options', () => {
    const builder = new Builder({importModule: {source: 'src/index.json', type: 'json'}}, () => '[]').run();
    expect(validateAuditConfig(defaultConfig)).to.deep.equal([]);
    expect(builder.audit()).to.equal(builder);
    const auditCodes = builder.container.defaultLogs.filter(({opt}) => opt?.auditCode).map(({opt}) => opt.auditCode);
    expect(auditCodes).to.have.ordered.members([
      ...Object.keys(defaultConfig.preflightChecks), ...Object.keys(defaultConfig.automaticChecks),
      'M001', 'M002', 'M003', 'M004', 'M005', 'M006'
    ]);
  });

  it('reads the exact relative or absolute YAML file and leaves normal builds working', () => {
    const file = path.join(directory, 'custom.yml');
    writeIsolatedConfig(file, validConfig);
    for (const args of [[], ['--audit', '--audit-config=custom.yml'], ['--audit', `--audit-config=${file}`]]) {
      const result = run(...args);
      expect(result.status, result.stdout + result.stderr).to.equal(0);
      if (args.length) {
        expect(result.stdout).to.include('Reading audit configuration file');
        expect(result.stdout).to.include('[A002]').and.to.include('[A021]');
      } else {
        expect(result.stdout).not.to.include('[A002]').and.not.to.include('[A021]');
      }
    }
    const config = {id: 'example-audit', automaticChecks: {A002: {description: 'Selected fields', severity: 'info', options: {paths: ['id']}}}, manualChecks: {}};
    const builder = new Builder({});
    expect(builder.audit(isolatedConfig(config))).to.equal(builder);
    expect(builder.container.defaultLogs.some((event) => event.opt?.auditCode === 'A002')).to.equal(true);
  });

  it('reads platform audit paths only with --audit and supports absolute paths', () => {
    const file = path.join(directory, 'custom.yml');
    writeIsolatedConfig(file, validConfig);
    for (const configPath of ['custom.yml', file]) {
      fs.writeFileSync(path.join(directory, 'platform.yml'), JSON.stringify({id: 'example', auditConfig: configPath}));
      const build = run();
      expect(build.status, build.stdout + build.stderr).to.equal(0);
      expect(build.stdout).not.to.include('Reading audit configuration file').and.not.to.include('[A002]');
      const result = run('--audit');
      expect(result.status, result.stdout + result.stderr).to.equal(0);
      expect(result.stdout).to.include('Reading audit configuration file').and.to.include('[A002]').and.to.include('[A021]');
    }
  });

  it('lets the CLI override the platform audit configuration', () => {
    fs.writeFileSync(path.join(directory, 'platform.yml'), 'id: example\nauditConfig: missing.yml\n');
    writeIsolatedConfig(path.join(directory, 'custom.yml'), validConfig);
    const result = run('--audit', '--audit-config=custom.yml');
    expect(result.status, result.stdout + result.stderr).to.equal(0);
    expect(result.stdout).to.include('Reading audit configuration file "custom.yml"').and.to.include('[A002]');
    expect(result.stdout).not.to.include('Cannot read audit configuration');
  });

  it('reports missing or invalid platform audit configuration', () => {
    fs.writeFileSync(path.join(directory, 'platform.yml'), 'id: example\nauditConfig: missing.yml\n');
    const build = run();
    expect(build.status, build.stdout + build.stderr).to.equal(0);
    expect(build.stdout).not.to.include('Reading audit configuration file');
    const missing = run('--audit');
    expect(missing.status, missing.stdout + missing.stderr).to.equal(2);
    expect(missing.stdout).to.include('Cannot read audit configuration file "missing.yml"');
    fs.writeFileSync(path.join(directory, 'platform.yml'), 'id: example\nauditConfig: 42\n');
    const invalid = run();
    expect(invalid.status, invalid.stdout + invalid.stderr).to.equal(2);
    const events = fs.readJsonSync(path.join(directory, 'build.log'));
    expect(events.some((event) => event.opt?.diagnosticCode === 'PLATFORM_DECLARATION_INVALID_PROPERTY_TYPE' && event.opt.path === '/auditConfig')).to.equal(true);
  });

  it('skips the audit and does not read its configuration when compilation fails', () => {
    for (const [platform, source] of [
      ['id: example\noptions:\n  unitsCheck: invalid\n', 'k @Const = 1;'],
      ['id: example\n', '@@@']
    ]) {
      fs.writeFileSync(path.join(directory, 'platform.yml'), platform);
      fs.writeFileSync(path.join(directory, 'index.heta'), source);
      const result = run('--audit', '--audit-config=missing.yml', '--log-mode=always');
      expect(result.status, result.stdout + result.stderr).to.equal(2);
      expect(result.stdout).to.include('Audit skipped because of compilation errors.');
      expect(fs.existsSync(path.join(directory, 'audit-report.md'))).to.equal(false);
      expect(result.stdout).not.to.include('Reading audit configuration file');
      expect(result.stdout).not.to.include('Cannot read audit configuration');
      expect(result.stdout).not.to.include('[A002]');
      const events = fs.readJsonSync(path.join(directory, 'build.log'));
      expect(events.some((event) => event.msg === 'Audit skipped because of compilation errors.')).to.equal(true);
      expect(events.some((event) => event.opt?.auditCode)).to.equal(false);
    }
  });

  it('skips a direct Builder audit after an initialization error', () => {
    const builder = new Builder({id: 'example', options: {unitsCheck: 'invalid'}});
    expect(builder.audit(isolatedConfig({id: 'incomplete'}))).to.equal(builder);
    expect(builder.container.defaultLogs.some((event) => event.msg === 'Audit skipped because of compilation errors.')).to.equal(true);
    expect(builder.container.defaultLogs.some((event) => event.opt?.checkId === 'audit-config-valid')).to.equal(false);
  });

  it('reports missing files and invalid YAML after building and saves the error', () => {
    for (const [file, content, message] of [
      ['missing.yml', null, 'Cannot read audit configuration file'],
      ['bad.yml', 'id: [', 'Wrong format of audit configuration file']
    ]) {
      if (content !== null) fs.writeFileSync(path.join(directory, file), content);
      const result = run('--audit', `--audit-config=${file}`);
      expect(result.status, result.stdout + result.stderr).to.equal(2);
      expect(result.stdout).to.include(message).and.to.include(file);
      expect(result.stdout).to.include('Start exporting to files');
      expect(result.stdout.indexOf('Start exporting to files')).to.be.lessThan(result.stdout.indexOf(message));
      expect(fs.readJsonSync(path.join(directory, 'build.log')).at(-1).msg).to.include(message);
    }
  });

  it('reports schema errors after building and does not run audits', () => {
    fs.writeFileSync(path.join(directory, 'invalid.yml'), validConfig + 'extraOption: true\n');
    const result = run('--audit', '--audit-config=invalid.yml');
    expect(result.status, result.stdout + result.stderr).to.equal(2);
    expect(result.stdout).to.include('unknown property "extraOption"');
    expect(result.stdout).to.include('Start exporting to files');
    expect(result.stdout).not.to.include('[A002]');
    expect(result.stdout.indexOf('Start exporting to files')).to.be.lessThan(result.stdout.indexOf('Invalid audit configuration'));
    const event = fs.readJsonSync(path.join(directory, 'build.log')).find((item) => item.opt?.checkId === 'audit-config-valid' && item.level === 'error');
    expect(event.opt.checkId).to.equal('audit-config-valid');
    expect(event.opt.diagnosticCode).to.equal('AUDIT_CONFIG_UNKNOWN_PROPERTY');
    expect(event.opt.params.additionalProperty).to.equal('extraOption');
  });

  it('rejects an empty configuration after building', () => {
    fs.writeFileSync(path.join(directory, 'empty.yml'), '');
    const result = run('--audit', '--audit-config=empty.yml');
    expect(result.status, result.stdout + result.stderr).to.equal(2);
    expect(result.stdout).to.include('Invalid audit configuration');
    expect(result.stdout).to.include('Start exporting to files');
  });

  it('rejects invalid check groups when Builder.audit is invoked directly', () => {
    const builder = new Builder({});
    expect(builder.logger.hasErrors).to.equal(false);
    builder.audit({automaticChecks: null});
    const errors = builder.container.defaultLogs.filter((event) => event.opt?.checkId === 'audit-config-valid');
    expect(errors).to.have.lengthOf(1);
    expect(errors[0]).to.include({level: 'error'});
    expect(errors[0].opt).to.include({diagnosticCode: 'AUDIT_CONFIG_INVALID_PROPERTY_TYPE', path: '/automaticChecks'});
    expect(builder.container.defaultLogs.some((event) => event.opt?.auditCode === 'A002')).to.equal(false);
  });

  it('classifies each schema violation in its own diagnostic event', () => {
    const config = {
      id: 42,
      automaticChecks: {A002: {severity: 'invalid', options: {}}},
      manualChecks: {}, extraOption: true
    };
    const builder = new Builder({}).audit(isolatedConfig(config));
    const errors = builder.container.defaultLogs.filter((event) => event.opt?.checkId === 'audit-config-valid');
    expect(errors.map((event) => event.opt.diagnosticCode)).to.include.members([
      'AUDIT_CONFIG_UNKNOWN_PROPERTY', 'AUDIT_CONFIG_INVALID_PROPERTY_TYPE', 'AUDIT_CONFIG_INVALID_VALUE'
    ]);
    expect(errors.find((event) => event.opt.keyword === 'enum').opt.path).to.equal('/automaticChecks/A002/severity');
    expect(errors.every((event) => event.opt.params && event.opt.keyword)).to.equal(true);
  });

  it('reports unregistered automatic check IDs at info by default and still runs registered checks', () => {
    const builder = new Builder({id: 'example'}).audit(isolatedConfig({
      automaticChecks: {
        A0333: {severity: 'error', options: {}},
        A002: {severity: 'error', options: {paths: ['id']}}
      }
    }));
    const logs = builder.container.defaultLogs;
    const result = logs.find(({opt}) => opt?.diagnosticCode === 'AUDIT_CONFIG_UNKNOWN_CHECK');
    expect(result.level).to.equal('info');
    expect(result.opt).to.include({auditCode: 'P002', status: 'fail'});
    expect(result.opt.list).to.deep.equal([{path: 'automaticChecks.A0333', checkId: 'A0333'}]);
    expect(result.msg).to.include('automaticChecks.A0333');
    expect(logs.find(({opt}) => opt?.auditCode === 'A002').opt.status).to.equal('pass');
    expect(builder.logger.hasErrors).to.equal(false);
  });

  it('uses configured fields, classes and descriptions in audit events', () => {
    writeIsolatedConfig(path.join(directory, 'custom.yml'), validConfig);
    const result = run('--audit', '--audit-config=custom.yml', '--log-mode=always');
    expect(result.status, result.stdout + result.stderr).to.equal(0);
    const events = fs.readJsonSync(path.join(directory, 'build.log'));
    const a002 = events.find((event) => event.opt?.auditCode === 'A002');
    const a021 = events.find((event) => event.opt?.auditCode === 'A021');
    expect(a002.msg).to.include('Check selected platform fields');
    expect(a002.opt.list).to.deep.equal(['version']);
    expect(a021.msg).to.include('Check selected component fields');
    const constants = a021.opt.list.find((item) => item.space === 'nameless').Const;
    expect(constants).to.deep.equal({title: ['k'], 'aux.doi': ['k']});
    const report = fs.readFileSync(path.join(directory, 'audit-report.md'), 'utf8');
    expect(report).to.include('Severity: info\n\n```\nnameless / Const / title: k\nnameless / Const / aux.doi: k\n```');
  });

  it('runs A003 with the configured version formats', () => {
    const config = validConfig.replace('manualChecks: {}', `  A003:
    description: Version format
    severity: warn
    options:
      formats: [date, date-revision]
manualChecks: {}`);
    writeIsolatedConfig(path.join(directory, 'custom.yml'), config);
    fs.writeFileSync(path.join(directory, 'platform.yml'), 'id: example\nversion: 2024-02-29-2\n');
    const passed = run('--audit', '--audit-config=custom.yml', '--log-mode=always');
    expect(passed.status, passed.stdout + passed.stderr).to.equal(0);
    let event = fs.readJsonSync(path.join(directory, 'build.log')).find((item) => item.opt?.auditCode === 'A003');
    expect(event).to.include({level: 'info'});
    expect(event.opt).to.include({status: 'pass', version: '2024-02-29-2'});

    fs.writeFileSync(path.join(directory, 'platform.yml'), 'id: example\nversion: 2023-02-29-x\n');
    const failed = run('--audit', '--audit-config=custom.yml', '--log-mode=always');
    expect(failed.status, failed.stdout + failed.stderr).to.equal(0);
    event = fs.readJsonSync(path.join(directory, 'build.log')).find((item) => item.opt?.auditCode === 'A003');
    expect(event).to.include({level: 'warn'});
    expect(event.opt).to.include({status: 'fail', version: '2023-02-29-x'});
  });

  it('runs A004 using the effective unitsCheck setting', () => {
    const config = validConfig.replace('manualChecks: {}', `  A004:
    description: Unit consistency checking must be enabled
    severity: error
    options: {}
manualChecks: {}`);
    writeIsolatedConfig(path.join(directory, 'custom.yml'), config);
    const disabled = run('--audit', '--audit-config=custom.yml', '--log-mode=always');
    expect(disabled.status, disabled.stdout + disabled.stderr).to.equal(2);
    let event = fs.readJsonSync(path.join(directory, 'build.log')).find((item) => item.opt?.auditCode === 'A004');
    expect(event.level).to.equal('error');
    expect(event.opt).to.include({status: 'fail', unitsCheck: false});

    const enabled = run('--audit', '--audit-config=custom.yml', '--units-check', '--log-mode=always');
    expect(enabled.status, enabled.stdout + enabled.stderr).to.equal(0);
    event = fs.readJsonSync(path.join(directory, 'build.log')).find((item) => item.opt?.auditCode === 'A004');
    expect(event.level).to.equal('info');
    expect(event.opt).to.include({status: 'pass', unitsCheck: true});
  });

  it('reports A008 as skipped, failed or passed according to unit-check diagnostics', () => {
    const config = validConfig.replace('manualChecks: {}', `  A008:
    description: Model time units must be explicitly defined
    severity: error
    options: {}
manualChecks: {}`);
    writeIsolatedConfig(path.join(directory, 'custom.yml'), config);
    const unavailable = run('--audit', '--audit-config=custom.yml', '--log-mode=always');
    expect(unavailable.status, unavailable.stdout + unavailable.stderr).to.equal(2);
    let event = fs.readJsonSync(path.join(directory, 'build.log')).find((item) => item.opt?.auditCode === 'A008');
    expect(event).to.include({level: 'error'});
    expect(event.opt.status).to.equal('skipped');
    expect(event.opt.summary).to.include('unitsCheck is disabled');

    const failed = run('--audit', '--audit-config=custom.yml', '--units-check', '--log-mode=always');
    expect(failed.status, failed.stdout + failed.stderr).to.equal(2);
    event = fs.readJsonSync(path.join(directory, 'build.log')).find((item) => item.opt?.auditCode === 'A008');
    expect(event.level).to.equal('error');
    expect(event.opt.status).to.equal('fail');
    expect(event.opt.list).to.deep.include({space: 'nameless', id: 't', path: 'units'});

    fs.writeFileSync(path.join(directory, 'index.heta'), 't {units: second}; k @Const = 1;');
    const passed = run('--audit', '--audit-config=custom.yml', '--units-check', '--log-mode=always');
    expect(passed.status, passed.stdout + passed.stderr).to.equal(0);
    event = fs.readJsonSync(path.join(directory, 'build.log')).find((item) => item.opt?.auditCode === 'A008');
    expect(event.level).to.equal('info');
    expect(event.opt.status).to.equal('pass');
  });

  it('runs A005 against all configured compiler versions', () => {
    const config = validConfig.replace('manualChecks: {}', `  A005:
    description: Required compiler versions
    severity: error
    options:
      versions: ["0.0.0", "1.0.0"]
manualChecks: {}`);
    writeIsolatedConfig(path.join(directory, 'custom.yml'), config);
    fs.writeFileSync(path.join(directory, 'platform.yml'), 'id: example\nbuilderVersion: ">=0.0.1"\n');
    const failed = run('--audit', '--audit-config=custom.yml', '--log-mode=always');
    expect(failed.status, failed.stdout + failed.stderr).to.equal(2);
    let event = fs.readJsonSync(path.join(directory, 'build.log')).find((item) => item.opt?.auditCode === 'A005');
    expect(event.level).to.equal('error');
    expect(event.opt).to.include({status: 'fail', builderVersion: '>=0.0.1'});
    expect(event.opt.list).to.deep.equal(['0.0.0']);

    fs.writeFileSync(path.join(directory, 'platform.yml'), 'id: example\nbuilderVersion: "*"\n');
    const wildcard = run('--audit', '--audit-config=custom.yml', '--log-mode=always');
    expect(wildcard.status, wildcard.stdout + wildcard.stderr).to.equal(2);
    event = fs.readJsonSync(path.join(directory, 'build.log')).find((item) => item.opt?.auditCode === 'A005');
    expect(event.opt.status).to.equal('fail');
    expect(event.opt.summary).to.include('must not be "*"');

    fs.writeFileSync(path.join(directory, 'platform.yml'), 'id: example\nbuilderVersion: ">=0.0.0"\n');
    const passed = run('--audit', '--audit-config=custom.yml', '--log-mode=always');
    expect(passed.status, passed.stdout + passed.stderr).to.equal(0);
    event = fs.readJsonSync(path.join(directory, 'build.log')).find((item) => item.opt?.auditCode === 'A005');
    expect(event.level).to.equal('info');
    expect(event.opt.status).to.equal('pass');
  });

  it('uses the effective export configuration for A006, including CLI overrides', () => {
    const config = validConfig.replace('manualChecks: {}', `  A006:
    description: Required export formats
    severity: error
    options:
      formats: [json, YAML]
manualChecks: {}`);
    writeIsolatedConfig(path.join(directory, 'custom.yml'), config);
    fs.writeFileSync(path.join(directory, 'platform.yml'), 'id: example\nexport:\n  - format: JSON\n  - format: yaml\n');
    const passed = run('--audit', '--audit-config=custom.yml', '--log-mode=always');
    expect(passed.status, passed.stdout + passed.stderr).to.equal(0);
    let event = fs.readJsonSync(path.join(directory, 'build.log')).find((item) => item.opt?.auditCode === 'A006');
    expect(event).to.include({level: 'info'});
    expect(event.opt.status).to.equal('pass');

    const failed = run('--audit', '--audit-config=custom.yml', '--export=JSON', '--log-mode=always');
    expect(failed.status, failed.stdout + failed.stderr).to.equal(2);
    event = fs.readJsonSync(path.join(directory, 'build.log')).find((item) => item.opt?.auditCode === 'A006');
    expect(event.level).to.equal('error');
    expect(event.opt.status).to.equal('fail');
    expect(event.opt.list).to.deep.equal(['YAML']);
  });

  it('checks required non-empty project files through the CLI read handler', () => {
    const config = validConfig.replace('automaticChecks:\n', `automaticChecks:
  A001:
    description: Required non-empty project files
    severity: error
    options:
      files:
        - [platform.yml, platform.json]
        - AUDIT.md
        - [README.md, README.txt]
`);
    writeIsolatedConfig(path.join(directory, 'custom.yml'), config);
    fs.writeFileSync(path.join(directory, 'AUDIT.md'), ' \n');
    fs.writeFileSync(path.join(directory, 'README.txt'), 'Project description');
    const failed = run('--audit', '--audit-config=custom.yml', '--log-mode=always');
    expect(failed.status, failed.stdout + failed.stderr).to.equal(2);
    let event = fs.readJsonSync(path.join(directory, 'build.log')).find((item) => item.opt?.auditCode === 'A001');
    expect(event.level).to.equal('error');
    expect(event.opt.list).to.deep.equal([{alternatives: [{file: 'AUDIT.md', reason: 'empty'}]}]);

    fs.writeFileSync(path.join(directory, 'AUDIT.md'), 'Audit notes');
    const passed = run('--audit', '--audit-config=custom.yml', '--log-mode=always');
    expect(passed.status, passed.stdout + passed.stderr).to.equal(0);
    event = fs.readJsonSync(path.join(directory, 'build.log')).find((item) => item.opt?.auditCode === 'A001');
    expect(event).to.include({level: 'info'});
    expect(event.opt.status).to.equal('pass');
  });

  it('checks nested paths in platform metadata', () => {
    const config = {
      id: 'test',
      automaticChecks: {A002: {description: 'Paths', severity: 'info', options: {paths: ['repository.url', 'repository.missing', 'options.absent.value', 'contributors[0]']}}},
      manualChecks: {}
    };
    const builder = new Builder({repository: {url: 'https://example.org'}, contributors: ['author']}).audit(isolatedConfig(config));
    const event = builder.container.defaultLogs.find((item) => item.opt?.auditCode === 'A002');
    expect(event.opt.list).to.deep.equal(['repository.missing', 'options.absent.value']);
  });

  it('applies severity only to failed audit results', () => {
    const base = {id: 'test', manualChecks: {}};
    for (const [severity, level] of [['info', 'info'], ['warn', 'warn'], ['error', 'error']]) {
      for (const id of ['A002', 'A021']) {
        const builder = new Builder({id: 'example'});
        builder.container.load({id: 'k', class: 'Const'});
        const options = id === 'A002' ? {paths: ['version']} : {Const: ['title']};
        builder.audit(isolatedConfig({...base, automaticChecks: {[id]: {description: 'test', severity, options}}}));
        const event = builder.container.defaultLogs.find((item) => item.opt?.auditCode === id);
        expect(event?.level, `${id} ${severity}`).to.equal(level);
        if (event) expect(event.opt.status).to.equal('fail');
        expect(builder.logger.hasErrors).to.equal(severity === 'error');

        const passed = new Builder({id: 'example'});
        const passedOptions = id === 'A002' ? {paths: ['id']} : {TimeSwitcher: ['title']};
        passed.audit(isolatedConfig({...base, automaticChecks: {[id]: {description: 'test', severity, options: passedOptions}}}));
        const passEvent = passed.container.defaultLogs.find((item) => item.opt?.auditCode === id);
        expect(passEvent.level, `${id} ${severity} pass`).to.equal('info');
        expect(passEvent.opt.status).to.equal('pass');
      }
    }
  });

  it('reports ignored checks as skipped without running them or validating their options', () => {
    const base = {id: 'test', manualChecks: {}};
    const builder = new Builder({id: 'example'}).audit(isolatedConfig({...base, automaticChecks: {
      A002: {severity: 'ignore', options: {}},
      A021: {severity: 'ignore', options: {UnknownClass: ['title']}}
    }}));
    expect(builder.logger.hasErrors).to.equal(false);
    const skipped = builder.container.defaultLogs.filter((event) => ['A002', 'A021'].includes(event.opt?.auditCode));
    expect(skipped.map(({level, opt}) => [level, opt.auditCode, opt.status])).to.deep.equal([
      ['info', 'A002', 'skipped'], ['info', 'A021', 'skipped']
    ]);
    expect(skipped[0].msg).to.equal('[A002]: SKIPPED');
    expect(skipped[0].opt.summary).to.equal('');
    const passed = new Builder({id: 'example'}).audit(isolatedConfig({...base, automaticChecks: {
      A002: {description: 'Selected fields', severity: 'ignore', options: {paths: ['id']}},
      A021: {severity: 'ignore', options: {TimeSwitcher: ['title']}}
    }}));
    expect(passed.container.defaultLogs.filter((event) =>
      ['A002', 'A021'].includes(event.opt?.auditCode) && event.opt.status === 'skipped')).to.have.lengthOf(2);
    expect(passed.container.defaultLogs.find((event) => event.opt?.auditCode === 'A002').msg)
      .to.equal('[A002] Selected fields: SKIPPED');
  });

  it('includes audit errors in the command result', () => {
    const config = validConfig.replace('description: Check selected platform fields\n    severity: info', 'description: Check selected platform fields\n    severity: error');
    writeIsolatedConfig(path.join(directory, 'custom.yml'), config);
    const result = run('--audit', '--audit-config=custom.yml', '--log-mode=always');
    expect(result.status, result.stdout + result.stderr).to.equal(2);
    expect(result.stdout).to.include('Compilation finished with SUCCESS!');
    expect(result.stdout).to.include('Audit finished with ERRORS!');
    const event = fs.readJsonSync(path.join(directory, 'build.log')).find((item) => item.opt?.auditCode === 'A002');
    expect(event.level).to.equal('error');
    expect(event.opt.status).to.equal('fail');
    const filtered = run('--audit', '--audit-config=custom.yml', '--log-level=crit', '--log-mode=always');
    expect(filtered.status, filtered.stdout + filtered.stderr).to.equal(2);
  });

  it('rejects unknown A021 classes as invalid check options', () => {
    const config = validConfig.replace('Const: [title, aux.doi]', 'TypoClass: [title]');
    writeIsolatedConfig(path.join(directory, 'custom.yml'), config);
    const result = run('--audit', '--audit-config=custom.yml');
    expect(result.status, result.stdout + result.stderr).to.equal(2);
    expect(result.stdout).to.include('Unknown class "TypoClass"');
    const event = fs.readJsonSync(path.join(directory, 'build.log')).find((item) => item.opt?.diagnosticCode === 'AUDIT_CHECK_INVALID_OPTIONS');
    expect(event.opt).to.include({auditCode: 'A021', path: 'options.TypoClass', className: 'TypoClass'});
    const builder = new Builder({});
    const invalidConfig = {id: 'test', manualChecks: {}, automaticChecks: {A021: {severity: 'info', options: {TypoClass: ['title']}}}};
    expect(() => builder.audit(isolatedConfig(invalidConfig))).to.throw(HetaLevelError, 'TypoClass');
  });

  it('accepts registered classes even when the model has no instances', () => {
    const base = {id: 'test', manualChecks: {}};
    const builder = new Builder({}).audit(isolatedConfig({...base, automaticChecks: {A021: {description: 'test', severity: 'info', options: {TimeSwitcher: ['title']}}}}));
    const event = builder.container.defaultLogs.find((item) => item.opt?.auditCode === 'A021');
    expect(event.opt.status).to.equal('pass');
  });

  it('reports invalid options for both implemented checks', () => {
    const base = {id: 'test', manualChecks: {}};
    const cases = [
      ['A002', {}, 'options.paths'],
      ['A002', {paths: []}, 'options.paths'],
      ['A002', {paths: 'id'}, 'options.paths'],
      ['A002', {paths: ['']}, 'options.paths[0]'],
      ['A002', {paths: ['bad path']}, 'options.paths[0]'],
      ['A002', {paths: ['id'], extra: true}, 'options.extra'],
      ['A021', {Const: 'title'}, 'options.Const'],
      ['A021', {Const: [42]}, 'options.Const[0]'],
      ['A021', {Const: ['a..b']}, 'options.Const[0]'],
      ['A021', {Const: ['bad path']}, 'options.Const[0]']
    ];
    for (const [id, options, path] of cases) {
      const builder = new Builder({});
      let thrown;
      try {
        builder.audit(isolatedConfig({...base, automaticChecks: {[id]: {description: 'test', severity: 'info', options}}}));
      } catch (error) {
        thrown = error;
      }
      expect(thrown, `${id} ${path}`).to.be.instanceOf(HetaLevelError);
      expect(thrown.opt).to.include({diagnosticCode: 'AUDIT_CHECK_INVALID_OPTIONS', auditCode: id, path});
      expect(thrown.message).to.include(`Invalid options for check ${id}:`).and.not.to.include(`[${id}]`);
      expect(thrown.message).to.include(path);
    }
  });

  it('explains invalid option types and allowed policy values', () => {
    const builder = new Builder({}).audit({
      automaticChecks: {A002: {severity: 'invalid', options: {}}}
    });
    const event = builder.container.defaultLogs.find((item) => item.opt?.keyword === 'enum');
    expect(event.msg).to.include('/automaticChecks/A002/severity').and.to.include('ignore, info, warn, error');
    expect(() => new Builder({}).audit(isolatedConfig({automaticChecks: {A002: {severity: 'info', options: {paths: 'id'}}}})))
      .to.throw(HetaLevelError, 'must be array; got string');
  });

  it('checks only the type of options in the configuration schema', () => {
    const base = {id: 'test', manualChecks: {}};
    expect(validateAuditConfig({...base, automaticChecks: {A021: {severity: 'info', options: {Const: 'title', custom: 42}}}})).to.deep.equal([]);
    const invalid = validateAuditConfig({...base, automaticChecks: {A021: {severity: 'info', options: 'invalid'}}});
    expect(invalid.some((error) => error.diagnosticCode === 'AUDIT_CONFIG_INVALID_PROPERTY_TYPE' && error.path === '/automaticChecks/A021/options')).to.equal(true);
    const missingOptions = new Builder({}).audit(isolatedConfig({...base, automaticChecks: {A003: {description: 'test', severity: 'info'}}}));
    expect(missingOptions.container.defaultLogs.some((event) =>
      event.opt?.diagnosticCode === 'AUDIT_CONFIG_MISSING_PROPERTY' &&
      event.opt.path === '/automaticChecks/A003' && event.opt.params.missingProperty === 'options'
    )).to.equal(true);
    const missingSeverity = new Builder({}).audit(isolatedConfig({...base, automaticChecks: {A002: {options: {paths: ['id']}}}}));
    expect(missingSeverity.container.defaultLogs.some((event) =>
      event.opt?.diagnosticCode === 'AUDIT_CONFIG_MISSING_PROPERTY' &&
      event.opt.path === '/automaticChecks/A002' && event.opt.params.missingProperty === 'severity'
    )).to.equal(true);
  });

});
