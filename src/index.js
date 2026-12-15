/*
  Entry file for Node.js
  It does not use compiled templates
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

Builder._templates = require('./templates').templates;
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
