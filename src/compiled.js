/*
  Entry file to use precompiled templates.
*/

const {
  Builder,
  Container,
  coreItems,
  ModuleSystem,
  HetaLevelError
} = require('./entry-common');

const { Logger, Transport, StdoutTransport, StringTransport, JSONTransport } = require('./logger');

const runAudit = require('./audit/run');

Builder._templates = require('./compiled-templates').templates;
Builder.prototype.audit = function(auditConfig) {
  runAudit(this, auditConfig);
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
