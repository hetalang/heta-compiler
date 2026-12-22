#!/usr/bin/env node

// error codes for CLI
// 0 - OK
// 1 - unexpected error
// 2 - error because of wrong input

const { Command, Option } = require('commander');
const program = new Command();
const fs = require('fs-extra');
const path = require('path');
// The SEA build replaces this import with ../src/compiled.js at bundle time.
const { Builder, Logger, StdoutTransport, StringTransport, JSONTransport } = require('../src');
const YAML = require('js-yaml'); // https://www.npmjs.com/package/js-yaml
const { bugs } = require('../package');
const colors = require('colors');
const { printVersionMessage } = require('./print-version-message');
const renderAuditReport = require('../src/audit/render-report');

class CLILevelError extends Error {
  constructor(message) {
    super(message);
    this.name = 'CLILevelError';
  }
}

let contactMessage = colors.bgRed(`
 +-------------------------------------------------------------------+ 
 | Internal "Heta compiler" error, contact the developers.           | 
 | Create an issue: ${bugs.url} | 
 | or mail to: ${bugs.email}                                      | 
 +-------------------------------------------------------------------+ 
`);

program
  .name('heta build')
  .description('Compile Heta based platform and create set of export files.')
  //.arguments('<cmd> [dir]')
  .usage('[options] [dir]')
  // options
  .option('--units-check', 'Check all Records for unit consistency.')
  .option('--debug', 'If set the raw module output will be stored in "meta".')
  .option('--dist-dir <filepath>', 'Set export directory path, where to store exported files.')
  .option('--meta-dir <filepath>', 'Set meta directory path.')
  // moduleImport
  .option('-s, --source <filepath>', 'path to main heta module.')
  .option('-t, --type <heta|table|xlsx|json|yaml|sbml>', 'type of source file.')
  .option('-e, --export <formats>', 'export formats: "JSON,XLSX" or "{format:JSON},{format:XLSX,omitRows:3}"')
  // cli level
  .option('-d, --declaration <filepath>', 'declaration file name without extension to search throught extensions: ["", ".json", ".yml"]')
  .option('--audit', 'Run the model audit after compilation and export.')
  .option('--audit-config <filepath>', 'Set the YAML configuration path used by --audit.')
  .option('--skip-updates', 'Skip checking newer version of heta-compiler.') // checking newer version of heta-compiler
  .option('--log-level <debug|info|warn|error|crit>', 'Set minimum log level for console and log file.', 'info')
  .option('-L, --log-mode <never|error|always>', 'When to create log file.', 'error')
  .option('--log-path <filepath>', 'Set log file path.', 'build.log')
  .addOption(new Option('--log-format <text|json>', 'Set log file format.')
    .choices(['text', 'json']).default('text'))
  .parse(process.argv);

const logEntries = [];
const LogTransport = program.opts().logFormat === 'json' ? JSONTransport : StringTransport;
const logger = new Logger()
  .addTransport(new StdoutTransport(program.opts().logLevel))
  .addTransport(new LogTransport(program.opts().logLevel, logEntries));
let logFilePath = null;
let auditReport;

async function main() {
  let args = program.args;   // target directory
  let cliOptions = program.opts(); // cli declaration + name of declaration file + log level

  // set target directory of platform and check if exist
  let targetDir = path.normalize(args[0] || '.');
  let targetDirAbs = path.resolve(targetDir);
  if (!fs.existsSync(targetDir) || !fs.statSync(targetDir).isDirectory()) { // check if it does not exist or not a directory
    throw new CLILevelError(`Target directory "${targetDir}" does not exist.`);
  }
  
  // set targetDir as working directory
  process.chdir(targetDir);
  
  logFilePath = path.resolve(targetDirAbs, cliOptions.logPath);
  if (fs.existsSync(logFilePath) && fs.lstatSync(logFilePath).isFile()) {
    fs.unlinkSync(logFilePath);
  }

  process.stdout.write(`Running compilation in directory "${targetDirAbs}"...\n`);

  // 0. empty declaration
  let declaration = {options: {}, importModule: {}, export: []};

  // 1. declaration from file
  // search
  let searches = ['', '.json', '.yml']
    .map((ext) => (cliOptions.declaration || 'platform') + ext);
  let extensionNumber = searches
    .map((x) => fs.existsSync(x) && fs.statSync(x).isFile() ) // check if it exist and is file
    .indexOf(true);
  // is declaration file found ?
  if (!cliOptions.declaration && extensionNumber === -1) {
    logger.info('No declaration file, running with defaults...', {});
  } else if (extensionNumber === -1) {
    throw new CLILevelError(`Declaration file "${cliOptions.declaration}" not found.`);
  } else {
    let declarationFile = searches[extensionNumber];
    logger.info(`Reading declaration file "${declarationFile}"...`, {});
    let declarationText;
    try {
      declarationText = fs.readFileSync(declarationFile);
    } catch (error) {
      throw new CLILevelError(`Cannot read declaration file "${declarationFile}": ${error.message}`);
    }
    try {
      let declarationFromFile = YAML.load(declarationText);
      if (typeof declarationFromFile !== 'object'){
        throw new Error('Not an object.');
      }
      Object.assign(declaration, declarationFromFile);
    } catch (error) {
      throw new CLILevelError(`Wrong format of declaration file: \n"${error.message}"`);
    }
  }

  // 2. declaration from cli
  // parse export
  try {
    var exportItems = parseExportOption(cliOptions.export);
  } catch (error) {
    throw new CLILevelError(`Wrong format of export option: "${cliOptions.export}"`);
  }

  // update declaration
  cliOptions.unitsCheck !== undefined && (declaration.options.unitsCheck = cliOptions.unitsCheck);
  cliOptions.debug !== undefined && (declaration.options.debug = cliOptions.debug);
  cliOptions.distDir !== undefined && (declaration.options.distDir = cliOptions.distDir);
  cliOptions.metaDir !== undefined && (declaration.options.metaDir = cliOptions.metaDir);
  cliOptions.source !== undefined && (declaration.importModule.source = cliOptions.source);
  cliOptions.type !== undefined && (declaration.importModule.type = cliOptions.type);
  cliOptions.export !== undefined && (declaration.export = exportItems);
  cliOptions.auditConfig !== undefined && (declaration.auditConfig = cliOptions.auditConfig);

  // 3. run builder (set declaration defaults internally)
  let builder = new Builder(
    declaration,
    fs.readFileSync,
    fs.outputFileSync,
    logger
  ).run();

  if (builder.container.hetaErrors().length > 0) {
    logger.error('Compilation finished with ERRORS!', {});
  } else {
    logger.info('Compilation finished with SUCCESS!', {});
  }

  const configFile = declaration.auditConfig;
  if (cliOptions.audit) {
    if (builder.logger.hasErrors) {
      logger.warn('Audit skipped because of compilation errors.');
      return builder;
    }

    const {defaultLogs} = builder.container;
    auditReport = {
      filePath: path.join(targetDirAbs, 'audit-report.md'),
      logs: defaultLogs,
      start: defaultLogs.length
    };
    let auditConfig;
    if (typeof configFile === 'string') {
      logger.info(`Reading audit configuration file "${configFile}"...`);
      let configText;
      try {
        configText = fs.readFileSync(configFile, 'utf8');
      } catch (error) {
        throw new CLILevelError(`Cannot read audit configuration file "${configFile}": ${error.message}`);
      }
      try {
        auditConfig = YAML.load(configText) ?? null;
      } catch (error) {
        throw new CLILevelError(`Wrong format of audit configuration file "${configFile}": ${error.message}`);
      }
    }

    builder.audit(auditConfig);

    if (builder.container.hetaErrors().length > 0) {
      logger.error('Audit finished with ERRORS!', {auditFinished: true});
    } else {
      logger.info('Audit finished with SUCCESS!', {auditFinished: true});
    }
  }

  return builder;
}

function parseExportOption(value = '') {
  let exportYAML = '[' + value.replace(/:/g, ': ') + ']';
  var exportItems = YAML.load(exportYAML).map((x) => {
    if (typeof x === 'string') {
      return { format: x };
    } else {
      return x;
    }
  });

  return exportItems;
}

// simulatanious run
Promise.all([
  main(),
  !program.opts().skipUpdates && printVersionMessage()
]).then(([builder]) => {
  if (builder.container.hetaErrors().length > 0) {
    process.exitCode = 2; // ERROR
  } else {
    process.exitCode = 0; // OK
  }
}).catch((error) => {
  if (error instanceof CLILevelError || error.name === 'HetaLevelError') {
    logger.error('Fast stop: ' + error.message, {...error.opt, fast: true});
    process.exitCode = 2;
  } else {
    logger.log('crit', contactMessage + '\n' + error.stack, {fast: true});
    process.exitCode = 1; // unexpected error
  }
}).finally(() => {
  const { logMode, logFormat } = program.opts();
  const shouldSave = logMode !== 'never'
    && (logMode !== 'error' || process.exitCode !== 0);

  if (logFilePath && shouldSave) {
    try {
      const content = logFormat === 'json'
        ? JSON.stringify(logEntries, null, 2) + '\n'
        : (logEntries.length ? logEntries.join('\n') + '\n' : '');
      fs.writeFileSync(logFilePath, content);
    } catch (error) {
      process.stderr.write(`Cannot save log file "${logFilePath}": ${error.message}\n`);
      process.exitCode = 1;
    }
  }
  if (auditReport) {
    const {filePath, logs, start} = auditReport;
    try {
      fs.writeFileSync(filePath, renderAuditReport(logs.slice(start)));
    } catch (error) {
      process.stderr.write(`Cannot save audit report "${filePath}": ${error.message}\n`);
      process.exitCode = 1;
    }
  }
  const output = process.exitCode === 0 ? process.stdout : process.stderr;
  output.write(`EXIT ${process.exitCode}.\n`);
});
