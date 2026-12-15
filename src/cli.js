/*
  Entry file for CLI applications
*/

const {
  Builder,
  Container,
  coreItems,
  ModuleSystem,
  HetaLevelError
} = require('./entry-common');

const { Logger, Transport, StdoutTransport, StringTransport, JSONTransport } = require('./logger');

const runLinter = require('./linter/run');

Builder._templates = require('./compiled-templates').templates;
Builder.prototype.lint = function(lintConfig) {
  runLinter(this, lintConfig);
  return this;
};

module.exports = {
  Builder,
  Container,
  coreItems,
  ModuleSystem,
  HetaLevelError,
  
  Logger,
  Transport,
  StdoutTransport,
  StringTransport,
  JSONTransport
};
